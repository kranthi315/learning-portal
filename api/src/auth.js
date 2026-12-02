import { createPublicKey, verify as verifySignature } from 'node:crypto';

const tenantIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const jwksCache = new Map();
const jwksCacheMilliseconds = 60 * 60 * 1000;

export class AuthenticationError extends Error {
  constructor(message, status = 401, code = 'INVALID_TOKEN') {
    super(message);
    this.name = 'AuthenticationError';
    this.status = status;
    this.code = code;
  }
}

function decodePart(part) {
  try {
    const value = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('JWT part must be a JSON object.');
    }
    return value;
  } catch {
    throw new AuthenticationError('The bearer token is malformed.');
  }
}

function parseTenantIds(value) {
  return (value || '').split(',').map((item) => item.trim().toLowerCase()).filter(Boolean);
}

async function getSigningKey(tenantId, keyId, fetchImpl, now, forceRefresh = false) {
  let entry = jwksCache.get(tenantId);
  if (forceRefresh && entry && now - entry.refreshedAt < 30000) {
    throw new AuthenticationError('The bearer token signing key is not recognized.');
  }
  if (forceRefresh || !entry || entry.expiresAt <= now) {
    const url = `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`;
    let response;
    try {
      response = await fetchImpl(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
    } catch (error) {
      throw new AuthenticationError('Identity provider keys could not be reached.', 503, 'IDENTITY_PROVIDER_UNAVAILABLE');
    }
    if (!response.ok) {
      throw new AuthenticationError('Identity provider keys could not be loaded.', 503, 'IDENTITY_PROVIDER_UNAVAILABLE');
    }

    let document;
    try {
      document = await response.json();
    } catch {
      throw new AuthenticationError('Identity provider keys are invalid.', 503, 'IDENTITY_PROVIDER_UNAVAILABLE');
    }
    if (!Array.isArray(document.keys) || document.keys.length === 0) {
      throw new AuthenticationError('Identity provider keys are invalid.', 503, 'IDENTITY_PROVIDER_UNAVAILABLE');
    }
    entry = {
      expiresAt: now + jwksCacheMilliseconds,
      refreshedAt: now,
      keys: document.keys,
    };
    jwksCache.set(tenantId, entry);
  }

  const jwk = entry.keys.find((candidate) => candidate.kid === keyId
    && candidate.kty === 'RSA'
    && candidate.use === 'sig'
    && (!candidate.alg || candidate.alg === 'RS256'));
  if (!jwk) {
    if (!forceRefresh && now - entry.refreshedAt >= 30000) return getSigningKey(tenantId, keyId, fetchImpl, now, true);
    throw new AuthenticationError('The bearer token signing key is not recognized.');
  }
  try {
    return createPublicKey({ key: jwk, format: 'jwk' });
  } catch {
    throw new AuthenticationError('The bearer token signing key is invalid.', 503, 'IDENTITY_PROVIDER_UNAVAILABLE');
  }
}

export async function validateAccessToken(token, {
  env = process.env,
  fetchImpl = fetch,
  now = Date.now(),
} = {}) {
  if (typeof token !== 'string') throw new AuthenticationError('A bearer access token is required.');
  const allowedTenantIds = parseTenantIds(env.API_ALLOWED_TENANT_IDS);
  const audience = env.API_AUDIENCE?.trim();
  const requiredScope = env.API_REQUIRED_SCOPE?.trim() || 'access_as_user';
  const allowedClientIds = (env.API_ALLOWED_CLIENT_IDS || '').split(',').map((value) => value.trim()).filter(Boolean);
  if (!allowedTenantIds.length || allowedTenantIds.some((id) => !tenantIdPattern.test(id)) || !audience) {
    throw new AuthenticationError('The Learning Hub API identity configuration is incomplete.', 503, 'AUTH_CONFIGURATION_ERROR');
  }

  const parts = token.split('.');
  if (parts.length !== 3) throw new AuthenticationError('The bearer token is malformed.');
  const header = decodePart(parts[0]);
  const claims = decodePart(parts[1]);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    throw new AuthenticationError('The bearer token algorithm is not accepted.');
  }

  const tenantId = typeof claims.tid === 'string' ? claims.tid.toLowerCase() : '';
  if (!tenantIdPattern.test(tenantId) || !allowedTenantIds.includes(tenantId)) {
    throw new AuthenticationError('This organization is not authorized to use the Learning Hub.', 403, 'TENANT_NOT_ALLOWED');
  }
  const signingKey = await getSigningKey(tenantId, header.kid, fetchImpl, now);
  let validSignature = false;
  try {
    validSignature = verifySignature(
      'RSA-SHA256',
      Buffer.from(`${parts[0]}.${parts[1]}`),
      signingKey,
      Buffer.from(parts[2], 'base64url'),
    );
  } catch {
    throw new AuthenticationError('The bearer token signature is invalid.');
  }
  if (!validSignature) throw new AuthenticationError('The bearer token signature is invalid.');

  const timestamp = Math.floor(now / 1000);
  const tokenAudienceMatches = claims.aud === audience
    || (Array.isArray(claims.aud) && claims.aud.includes(audience));
  const issuer = `https://login.microsoftonline.com/${tenantId}/v2.0`;
  if (!tokenAudienceMatches || claims.iss !== issuer
    || typeof claims.exp !== 'number' || claims.exp <= timestamp
    || (typeof claims.nbf === 'number' && claims.nbf > timestamp)
    || claims.ver !== '2.0') {
    throw new AuthenticationError('The bearer token issuer, audience, or lifetime is invalid.');
  }

  const grantedScopes = typeof claims.scp === 'string' ? claims.scp.split(/\s+/) : [];
  if (!grantedScopes.includes(requiredScope)) {
    throw new AuthenticationError('The bearer token does not grant the required API scope.', 403, 'SCOPE_REQUIRED');
  }
  if (allowedClientIds.length) {
    const clientId = claims.azp || claims.appid;
    if (typeof clientId !== 'string' || !allowedClientIds.includes(clientId)) {
      throw new AuthenticationError('This client application is not authorized.', 403, 'CLIENT_NOT_ALLOWED');
    }
  }
  if (typeof claims.oid !== 'string' || !/^[0-9a-f-]{36}$/i.test(claims.oid)) {
    throw new AuthenticationError('The bearer token does not identify a user.');
  }

  return {
    tenantId,
    objectId: claims.oid.toLowerCase(),
    email: typeof claims.email === 'string' ? claims.email : (typeof claims.preferred_username === 'string' ? claims.preferred_username : ''),
    displayName: typeof claims.name === 'string' ? claims.name
      : (typeof claims.preferred_username === 'string' ? claims.preferred_username : (typeof claims.email === 'string' ? claims.email : '')),
  };
}

export function clearSigningKeyCache() {
  jwksCache.clear();
}

export function requireBearerToken(request) {
  const authorization = request.headers.get('authorization') || '';
  const match = /^Bearer ([A-Za-z0-9._~-]+)$/i.exec(authorization);
  if (!match) throw new AuthenticationError('A bearer access token is required.');
  return match[1];
}

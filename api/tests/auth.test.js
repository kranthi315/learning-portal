import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import test from 'node:test';
import { clearSigningKeyCache, requireBearerToken, validateAccessToken } from '../src/auth.js';

const tenantId = 'c2c06f03-7c47-4a81-9888-a95eddb1772f';
const audience = 'api://learning-hub-api';
const objectId = '902fcfb4-c2d8-4d38-a13e-f5724235fdb0';
const now = 1_800_000_000_000;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key', use: 'sig', kty: 'RSA' };
const env = {
  API_ALLOWED_TENANT_IDS: tenantId,
  API_AUDIENCE: audience,
  API_REQUIRED_SCOPE: 'access_as_user',
  API_ALLOWED_CLIENT_IDS: 'spa-client-id',
};

function createToken(claimOverrides = {}, headerOverrides = {}) {
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: 'test-key', ...headerOverrides })).toString('base64url');
  const claims = Buffer.from(JSON.stringify({
    aud: audience,
    iss: `https://login.microsoftonline.com/${tenantId}/v2.0`,
    tid: tenantId,
    oid: objectId,
    exp: Math.floor(now / 1000) + 60,
    nbf: Math.floor(now / 1000) - 60,
    ver: '2.0',
    scp: 'access_as_user',
    azp: 'spa-client-id',
    email: 'learner@example.org',
    name: 'Test Learner',
    ...claimOverrides,
  })).toString('base64url');
  const signingInput = `${header}.${claims}`;
  const signature = sign('RSA-SHA256', Buffer.from(signingInput), privateKey).toString('base64url');
  return `${signingInput}.${signature}`;
}

function fetchKeys() {
  return async () => ({ ok: true, json: async () => ({ keys: [jwk] }) });
}

test('accepts a signed token with configured tenant, audience, scope, and client', async () => {
  clearSigningKeyCache();
  const principal = await validateAccessToken(createToken(), { env, fetchImpl: fetchKeys(), now });
  assert.deepEqual(principal, {
    tenantId,
    objectId,
    email: 'learner@example.org',
    displayName: 'Test Learner',
  });
});

test('rejects invalid signatures', async () => {
  clearSigningKeyCache();
  const [header, claims, signature] = createToken().split('.');
  const replacement = signature[0] === 'A' ? 'B' : 'A';
  const token = `${header}.${claims}.${replacement}${signature.slice(1)}`;
  await assert.rejects(validateAccessToken(token, { env, fetchImpl: fetchKeys(), now }), /signature is invalid/);
});

test('rejects an unapproved tenant', async () => {
  clearSigningKeyCache();
  const token = createToken({ tid: 'd801e20d-0232-4c69-a8ca-f838a45bc3a9' });
  await assert.rejects(validateAccessToken(token, { env, fetchImpl: fetchKeys(), now }), { code: 'TENANT_NOT_ALLOWED' });
});

test('rejects wrong issuer, audience, lifetime, scope, and client', async (context) => {
  const cases = [
    [{ iss: 'https://login.microsoftonline.com/common/v2.0' }, {}, 'issuer, audience, or lifetime'],
    [{ aud: 'other-api' }, {}, 'issuer, audience, or lifetime'],
    [{ exp: Math.floor(now / 1000) - 1 }, {}, 'issuer, audience, or lifetime'],
    [{ nbf: Math.floor(now / 1000) + 60 }, {}, 'issuer, audience, or lifetime'],
    [{ scp: 'openid profile' }, {}, 'required API scope'],
    [{ azp: 'unknown-client' }, {}, 'client application'],
  ];
  for (const [claims, header, message] of cases) {
    await context.test(message, async () => {
      clearSigningKeyCache();
      await assert.rejects(validateAccessToken(createToken(claims, header), { env, fetchImpl: fetchKeys(), now }), new RegExp(message));
    });
  }
});

test('rejects an unsupported signing algorithm and incomplete API configuration', async () => {
  clearSigningKeyCache();
  await assert.rejects(
    validateAccessToken(createToken({}, { alg: 'none' }), { env, fetchImpl: fetchKeys(), now }),
    /algorithm is not accepted/,
  );
  await assert.rejects(
    validateAccessToken(createToken(), { env: {}, fetchImpl: fetchKeys(), now }),
    { code: 'AUTH_CONFIGURATION_ERROR', status: 503 },
  );
});

test('requires a bearer token header', () => {
  assert.throws(() => requireBearerToken(new Request('https://api.example.test/api/me')), { status: 401 });
  assert.equal(requireBearerToken(new Request('https://api.example.test/api/me', {
    headers: { Authorization: 'Bearer eyJhbGciOiJSUzI1NiJ9.eyJ0aWQiOiJ0ZXN0In0.signature' },
  })), 'eyJhbGciOiJSUzI1NiJ9.eyJ0aWQiOiJ0ZXN0In0.signature');
});

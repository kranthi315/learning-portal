import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { AuthenticationError } from './auth.js';
import { getPool, sql } from './database.js';

const sessionCookieName = 'learning_hub_demo_session';
const sessionLifetimeSeconds = 60 * 60;
const sessionIssuer = 'learning-hub-demo';
const sessionAudience = 'learning-hub';
const supportedRoles = new Set(['Student', 'Instructor', 'Administrator']);
const dummyPasswordHash = bcrypt.hash(randomBytes(32).toString('hex'), 12);

function isProduction(env) {
  return env.NODE_ENV?.toLowerCase() === 'production'
    || env.AZURE_FUNCTIONS_ENVIRONMENT?.toLowerCase() === 'production'
    || Boolean(env.WEBSITE_INSTANCE_ID || env.WEBSITE_SITE_NAME);
}

function configuredSigningSecret(env) {
  const secret = env.DEMO_AUTH_TOKEN_SECRET || '';
  return Buffer.byteLength(secret, 'utf8') >= 32 ? secret : '';
}

export function isDemoAuthEnabled(env = process.env) {
  if (env.DEMO_AUTH_ENABLED !== 'true' || !configuredSigningSecret(env)) return false;
  return !isProduction(env) || env.DEMO_AUTH_ALLOW_PRODUCTION === 'true';
}

function errorWithStatus(message, status, code) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

async function findDemoUser(email) {
  const pool = await getPool();
  const result = await pool.request()
    .input('email', sql.NVarChar(320), email)
    .query(`
      SELECT DemoUserId, Email, DisplayName, PasswordHash, Role, Status
      FROM dbo.LearningHubDemoUsers
      WHERE Email = @email
    `);
  return result.recordset[0] || null;
}

async function insertDemoStudent({ email, displayName, passwordHash }) {
  const pool = await getPool();
  try {
    const result = await pool.request()
      .input('email', sql.NVarChar(320), email)
      .input('displayName', sql.NVarChar(200), displayName)
      .input('passwordHash', sql.VarChar(100), passwordHash)
      .query(`
        INSERT INTO dbo.LearningHubDemoUsers (Email, DisplayName, PasswordHash, Role)
        OUTPUT inserted.DemoUserId, inserted.Email, inserted.DisplayName, inserted.Role, inserted.Status
        VALUES (@email, @displayName, @passwordHash, 'Student')
      `);
    return result.recordset[0];
  } catch (error) {
    if (error.number === 2601 || error.number === 2627) {
      throw errorWithStatus('A demo account with this email already exists. Sign in instead.', 409, 'DEMO_ACCOUNT_EXISTS');
    }
    throw error;
  }
}

export async function registerDemoStudent(email, password, displayName, createUser = insertDemoStudent) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const normalizedDisplayName = typeof displayName === 'string' ? displayName.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || normalizedEmail.length > 320) {
    throw errorWithStatus('Enter a valid personal email address.', 400, 'INVALID_DEMO_REGISTRATION');
  }
  if (!normalizedDisplayName || normalizedDisplayName.length > 200) {
    throw errorWithStatus('Enter your name (up to 200 characters).', 400, 'INVALID_DEMO_REGISTRATION');
  }
  if (typeof password !== 'string' || password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    throw errorWithStatus('Choose a password with at least 12 characters and no more than 72 UTF-8 bytes.', 400, 'INVALID_DEMO_REGISTRATION');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await createUser({
    email: normalizedEmail,
    displayName: normalizedDisplayName,
    passwordHash,
  });
  return serializeDemoUser(user);
}

export async function verifyDemoCredentials(email, password, selectedRole, lookupUser = findDemoUser) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail);
  const user = validEmail ? await lookupUser(normalizedEmail) : null;
  const fallbackHash = await dummyPasswordHash;
  const passwordMatches = await bcrypt.compare(password, user?.PasswordHash || fallbackHash);
  if (!user || user.Status !== 'Active' || !passwordMatches || (selectedRole && user.Role !== selectedRole)) {
    throw errorWithStatus('The demo email, password, or selected role is incorrect.', 401, 'INVALID_DEMO_CREDENTIALS');
  }
  if (!supportedRoles.has(user.Role)) {
    throw errorWithStatus('The demo account is not configured for an available role.', 503, 'DEMO_ACCOUNT_CONFIGURATION_ERROR');
  }
  return serializeDemoUser(user);
}

function encodeJson(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signatureFor(value, secret) {
  return createHmac('sha256', secret).update(value).digest();
}

export function createDemoSessionToken(user, secret, now = Date.now()) {
  if (Buffer.byteLength(secret || '', 'utf8') < 32) {
    throw errorWithStatus('Demo authentication signing is not configured.', 503, 'DEMO_AUTH_CONFIGURATION_ERROR');
  }
  const header = encodeJson({ alg: 'HS256', typ: 'JWT' });
  const issuedAt = Math.floor(now / 1000);
  const payload = encodeJson({
    iss: sessionIssuer,
    aud: sessionAudience,
    sub: user.userId,
    email: user.email,
    name: user.displayName,
    role: user.role,
    authType: 'demo',
    iat: issuedAt,
    exp: issuedAt + sessionLifetimeSeconds,
  });
  const unsignedToken = `${header}.${payload}`;
  return `${unsignedToken}.${signatureFor(unsignedToken, secret).toString('base64url')}`;
}

function decodeJsonPart(part) {
  try {
    const result = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error();
    return result;
  } catch {
    throw new AuthenticationError('The demo session is invalid.');
  }
}

export function verifyDemoSessionToken(token, {
  env = process.env,
  now = Date.now(),
} = {}) {
  const secret = configuredSigningSecret(env);
  if (!secret) throw new AuthenticationError('Demo authentication is not configured.', 503, 'DEMO_AUTH_CONFIGURATION_ERROR');
  if (typeof token !== 'string') throw new AuthenticationError('A demo session is required.');

  const parts = token.split('.');
  if (parts.length !== 3) throw new AuthenticationError('The demo session is invalid.');
  const header = decodeJsonPart(parts[0]);
  const claims = decodeJsonPart(parts[1]);
  if (header.alg !== 'HS256' || header.typ !== 'JWT') throw new AuthenticationError('The demo session algorithm is not accepted.');

  const actualSignature = Buffer.from(parts[2], 'base64url');
  const expectedSignature = signatureFor(`${parts[0]}.${parts[1]}`, secret);
  if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) {
    throw new AuthenticationError('The demo session signature is invalid.');
  }

  const timestamp = Math.floor(now / 1000);
  if (claims.iss !== sessionIssuer || claims.aud !== sessionAudience
    || claims.authType !== 'demo'
    || typeof claims.sub !== 'string'
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(claims.sub)
    || typeof claims.email !== 'string'
    || typeof claims.name !== 'string'
    || !supportedRoles.has(claims.role)
    || typeof claims.exp !== 'number'
    || claims.exp <= timestamp
    || typeof claims.iat !== 'number'
    || claims.iat > timestamp) {
    throw new AuthenticationError('The demo session has expired or is invalid.');
  }

  return {
    authType: 'demo',
    userId: claims.sub,
    email: claims.email,
    displayName: claims.name,
    role: claims.role,
    status: 'Active',
    profile: {},
  };
}

export async function getActiveDemoUserPrincipal(userId) {
  if (typeof userId !== 'string' || !/^[0-9a-f-]{36}$/i.test(userId)) {
    throw new AuthenticationError('The demo session user is invalid.');
  }
  const pool = await getPool();
  const result = await pool.request()
    .input('userId', sql.UniqueIdentifier, userId)
    .query(`
      SELECT DemoUserId, Email, DisplayName, Role, Status
      FROM dbo.LearningHubDemoUsers
      WHERE DemoUserId = @userId
    `);
  const user = result.recordset[0];
  if (!user || user.Status !== 'Active' || !supportedRoles.has(user.Role)) {
    throw new AuthenticationError('This demo account is disabled or no longer available.', 403, 'DEMO_ACCOUNT_DISABLED');
  }
  return serializeDemoUser(user, true);
}

export async function listDemoUsers() {
  const pool = await getPool();
  const result = await pool.request().query(`
    SELECT DemoUserId, Email, DisplayName, Role, Status
    FROM dbo.LearningHubDemoUsers
    ORDER BY DisplayName
  `);
  return result.recordset.map((user) => serializeDemoUser(user));
}

export async function updateDemoManagedUser(principal, userId, changes) {
  if (!/^[0-9a-f-]{36}$/i.test(userId)
    || !changes || typeof changes !== 'object' || Array.isArray(changes)
    || Object.keys(changes).some((key) => !['role', 'status'].includes(key))
    || !supportedRoles.has(changes.role)
    || !['Active', 'Disabled'].includes(changes.status)) {
    throw errorWithStatus('A valid demo user id, role, and status are required.', 400, 'INVALID_DEMO_USER_UPDATE');
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);
  await transaction.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
  try {
    const actorResult = await new sql.Request(transaction)
      .input('actorId', sql.UniqueIdentifier, principal.userId)
      .query(`
        SELECT DemoUserId, Role, Status
        FROM dbo.LearningHubDemoUsers WITH (UPDLOCK, HOLDLOCK)
        WHERE DemoUserId = @actorId
      `);
    const actor = actorResult.recordset[0];
    if (!actor || actor.Role !== 'Administrator' || actor.Status !== 'Active') {
      throw errorWithStatus('Administrator access is required.', 403, 'ADMIN_REQUIRED');
    }
    if (actor.DemoUserId.toLowerCase() === userId.toLowerCase()
      && (changes.role !== 'Administrator' || changes.status !== 'Active')) {
      throw errorWithStatus('You cannot remove your own active administrator access.', 400, 'SELF_DEMOTION_BLOCKED');
    }

    const updateResult = await new sql.Request(transaction)
      .input('userId', sql.UniqueIdentifier, userId)
      .input('actorId', sql.UniqueIdentifier, principal.userId)
      .input('role', sql.VarChar(20), changes.role)
      .input('status', sql.VarChar(20), changes.status)
      .query(`
        DECLARE @previousRole VARCHAR(20), @previousStatus VARCHAR(20);
        SELECT @previousRole = Role, @previousStatus = Status
        FROM dbo.LearningHubDemoUsers WITH (UPDLOCK, HOLDLOCK)
        WHERE DemoUserId = @userId;
        IF @previousStatus IS NOT NULL
        BEGIN
          UPDATE dbo.LearningHubDemoUsers
          SET Role = @role, Status = @status, UpdatedAt = SYSUTCDATETIME()
          WHERE DemoUserId = @userId;
          INSERT INTO dbo.LearningHubDemoUserAccessAudit
            (ActorDemoUserId, TargetDemoUserId, PreviousRole, PreviousStatus, NewRole, NewStatus)
          VALUES
            (@actorId, @userId, @previousRole, @previousStatus, @role, @status);
        END
        SELECT DemoUserId, Email, DisplayName, Role, Status
        FROM dbo.LearningHubDemoUsers
        WHERE DemoUserId = @userId
      `);
    const target = updateResult.recordset[0];
    if (!target) throw errorWithStatus('The requested demo user was not found.', 404, 'DEMO_USER_NOT_FOUND');
    await transaction.commit();
    return serializeDemoUser(target);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

function encodeCookieValue(request, value, maxAge) {
  const origin = request.headers.get('origin');
  let crossSite = false;
  if (origin) {
    try {
      const requestUrl = new URL(request.url);
      const browserUrl = new URL(origin);
      crossSite = requestUrl.protocol !== browserUrl.protocol
        || requestUrl.hostname !== browserUrl.hostname;
    } catch {
      crossSite = true;
    }
  }
  const secure = isProduction(process.env) || crossSite;
  const sameSite = crossSite ? 'None' : 'Lax';
  return `${sessionCookieName}=${value}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}

export function sessionCookie(request, token) {
  return encodeCookieValue(request, token, sessionLifetimeSeconds);
}

export function expiredSessionCookie(request) {
  return `${encodeCookieValue(request, '', 0)}; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

export function getDemoSessionToken(request) {
  const cookieHeader = request.headers.get('cookie') || '';
  const cookie = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookieName}=`));
  return cookie ? cookie.slice(sessionCookieName.length + 1) : '';
}

export function serializeDemoUser(user, asPrincipal = false) {
  const result = {
    userId: user.DemoUserId || user.userId,
    email: user.Email || user.email,
    displayName: user.DisplayName || user.displayName,
    role: user.Role || user.role,
    status: user.Status || user.status || 'Active',
    profile: {},
  };
  return asPrincipal ? { ...result, authType: 'demo' } : result;
}

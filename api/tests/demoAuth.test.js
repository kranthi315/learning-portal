import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import test from 'node:test';
import {
  createDemoSessionToken,
  expiredSessionCookie,
  getDemoSessionToken,
  isDemoAuthEnabled,
  sessionCookie,
  verifyDemoCredentials,
  verifyDemoSessionToken,
} from '../src/demoAuth.js';
import { assertAllowedRole } from '../src/authorize.js';
import { requireAllowedOrigin } from '../src/http.js';

const signingSecret = randomBytes(48).toString('base64url');
const demoUserId = 'c2c06f03-7c47-4a81-9888-a95eddb1772f';

test('demo authentication requires explicit enablement and a strong signing secret', () => {
  assert.equal(isDemoAuthEnabled({ DEMO_AUTH_TOKEN_SECRET: signingSecret }), false);
  assert.equal(isDemoAuthEnabled({ DEMO_AUTH_ENABLED: 'true', DEMO_AUTH_TOKEN_SECRET: 'too-short' }), false);
  assert.equal(isDemoAuthEnabled({
    DEMO_AUTH_ENABLED: 'true',
    DEMO_AUTH_TOKEN_SECRET: signingSecret,
    WEBSITE_INSTANCE_ID: 'azure-instance',
  }), false);
  assert.equal(isDemoAuthEnabled({
    DEMO_AUTH_ENABLED: 'true',
    DEMO_AUTH_ALLOW_PRODUCTION: 'true',
    DEMO_AUTH_TOKEN_SECRET: signingSecret,
    WEBSITE_INSTANCE_ID: 'azure-instance',
  }), true);
});

test('demo credential verification checks the stored bcrypt hash and selected role', async () => {
  const password = randomBytes(32).toString('hex');
  const user = {
    DemoUserId: demoUserId,
    Email: 'learner@learninghub.demo',
    DisplayName: 'Demo Learner',
    PasswordHash: await bcrypt.hash(password, 4),
    Role: 'Student',
    Status: 'Active',
  };
  const lookupUser = async (email) => email === user.Email ? user : null;

  const profile = await verifyDemoCredentials(user.Email.toUpperCase(), password, 'Student', lookupUser);
  assert.deepEqual(profile, {
    userId: demoUserId,
    email: user.Email,
    displayName: user.DisplayName,
    role: 'Student',
    status: 'Active',
    profile: {},
  });
  await assert.rejects(
    verifyDemoCredentials(user.Email, password, 'Administrator', lookupUser),
    { code: 'INVALID_DEMO_CREDENTIALS', status: 401 },
  );
  await assert.rejects(
    verifyDemoCredentials(user.Email, 'wrong-password', 'Student', lookupUser),
    { code: 'INVALID_DEMO_CREDENTIALS', status: 401 },
  );
});

test('signed demo sessions reject tampering and expiration', () => {
  const now = 1_800_000_000_000;
  const user = {
    userId: demoUserId,
    email: 'learner@learninghub.demo',
    displayName: 'Demo Learner',
    role: 'Student',
  };
  const token = createDemoSessionToken(user, signingSecret, now);
  const env = { DEMO_AUTH_TOKEN_SECRET: signingSecret };
  assert.equal(verifyDemoSessionToken(token, { env, now }).role, 'Student');
  assert.throws(() => verifyDemoSessionToken(token, { env, now: now + 60 * 60 * 1000 }), { status: 401 });
  const [header, claims, encodedSignature] = token.split('.');
  const tamperedSignature = Buffer.from(encodedSignature, 'base64url');
  tamperedSignature[0] ^= 1;
  assert.throws(
    () => verifyDemoSessionToken(`${header}.${claims}.${tamperedSignature.toString('base64url')}`, { env, now }),
    /signature is invalid/,
  );
});

test('demo cookie extraction and server role checks do not trust a requested role', () => {
  const request = new Request('https://api.example.test/api/me', {
    headers: { Cookie: 'other=value; learning_hub_demo_session=signed-token' },
  });
  assert.equal(getDemoSessionToken(request), 'signed-token');
  assert.doesNotThrow(() => assertAllowedRole('Administrator', ['Administrator']));
  assert.throws(() => assertAllowedRole('Student', ['Administrator']), {
    code: 'ROLE_NOT_AUTHORIZED',
    status: 403,
  });
  assert.throws(() => assertAllowedRole('Student', ['Instructor']), {
    code: 'ROLE_NOT_AUTHORIZED',
    status: 403,
  });
});

test('demo session cookies are HTTP-only and secure for cross-site HTTPS APIs', () => {
  const sameSiteRequest = new Request('http://localhost:7071/api/demo-auth/login', {
    headers: { Origin: 'http://localhost:5173' },
  });
  const localCookie = sessionCookie(sameSiteRequest, 'signed-token');
  assert.match(localCookie, /HttpOnly/);
  assert.match(localCookie, /SameSite=Lax/);
  assert.doesNotMatch(localCookie, /; Secure/);
  assert.match(expiredSessionCookie(sameSiteRequest), /Max-Age=0/);

  const crossSiteRequest = new Request('https://api.example.test/api/demo-auth/login', {
    headers: { Origin: 'https://portal.example.org' },
  });
  const crossSiteCookie = sessionCookie(crossSiteRequest, 'signed-token');
  assert.match(crossSiteCookie, /SameSite=None/);
  assert.match(crossSiteCookie, /; Secure/);
});

test('demo state-changing endpoints require an explicitly allowed browser origin', () => {
  const allowedRequest = new Request('https://api.example.test/api/demo-auth/login', {
    method: 'POST',
    headers: { Origin: 'https://portal.example.test' },
  });
  assert.doesNotThrow(() => requireAllowedOrigin(allowedRequest, ['https://portal.example.test']));
  assert.throws(() => requireAllowedOrigin(allowedRequest, ['https://other.example.test']), {
    code: 'ORIGIN_NOT_ALLOWED',
    status: 403,
  });
  assert.throws(() => requireAllowedOrigin(new Request('https://api.example.test/api/demo-auth/logout', {
    method: 'POST',
  }), ['https://portal.example.test']), {
    code: 'ORIGIN_NOT_ALLOWED',
    status: 403,
  });
});

test('SQL demo seed contains all roles with bcrypt hashes and no plaintext passwords', async () => {
  const seed = await readFile(new URL('../sql/002-create-demo-auth-users.sql', import.meta.url), 'utf8');
  for (const [email, role] of [
    ['admin@learninghub.demo', 'Administrator'],
    ['instructor@learninghub.demo', 'Instructor'],
    ['student@learninghub.demo', 'Student'],
  ]) {
    assert.match(seed, new RegExp(`${email.replaceAll('.', '\\.')}[^\\n]*`));
    assert.match(seed, new RegExp(`'${role}'`));
  }
  const hashes = [...seed.matchAll(/'\$2b\$12\$[^']+'/g)].map(([hash]) => hash.slice(1, -1));
  assert.equal(hashes.length, 3);
  assert.ok(hashes.every((hash) => /^\$2b\$12\$[./A-Za-z0-9]{53}$/.test(hash)));
  assert.doesNotMatch(seed, /AdminDemo@2026|InstructorDemo@2026|StudentDemo@2026/);
});

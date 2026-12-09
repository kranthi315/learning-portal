import { getApiAccessToken } from './auth.js';

const baseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const applicationRoles = new Set(['Student', 'Instructor', 'Administrator']);
let demoSessionActive = false;
const demoAuthPaths = {
  config: 'api/demo-auth/config',
  login: 'api/demo-auth/login',
  register: 'api/demo-auth/register',
  session: 'api/demo-auth/session',
  logout: 'api/demo-auth/logout',
};

export class LearningApiError extends Error {
  constructor(message, status, cause, code) {
    super(message);
    this.name = 'LearningApiError';
    this.status = status;
    this.cause = cause;
    this.code = code;
  }
}

export const serviceMode = baseUrl ? 'azure-functions' : 'unconfigured';

export function setDemoSessionActive(active) {
  demoSessionActive = active;
}

export async function apiRequest(path, options = {}) {
  if (!baseUrl) {
    throw new Error('The Learning Hub API is not configured. Set VITE_API_BASE_URL before signing in.');
  }

  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (!demoSessionActive) {
    const accessToken = await getApiAccessToken();
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const apiBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const normalizedPath = path.replace(/^\/+/, '');
  let response;
  try {
    response = await fetch(new URL(normalizedPath, apiBase), {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (error) {
    throw new LearningApiError('Unable to reach the Learning Hub service. Check your connection or contact your administrator.', 0, error);
  }

  if (response.status === 401) {
    window.dispatchEvent(new Event('learninghub:session-expired'));
    throw new LearningApiError('Your sign-in session has expired. Sign in again to continue.', 401);
  }
  if (response.status === 403) {
    const body = await readErrorBody(response);
    if (body?.code === 'ACCOUNT_PENDING') {
      throw new LearningApiError('Your account is awaiting administrator approval. Contact your Learning Hub administrator.', 403, undefined, body.code);
    }
    if (body?.code === 'ACCOUNT_DISABLED') {
      throw new LearningApiError('Your Learning Hub account is disabled. Contact your administrator.', 403, undefined, body.code);
    }
    if (body?.code === 'DEMO_ACCOUNT_DISABLED' || body?.code === 'DEMO_AUTH_DISABLED') {
      const message = body.code === 'DEMO_ACCOUNT_DISABLED'
        ? 'This demo account is disabled. Sign in with an active account.'
        : 'Demo sign-in has been disabled by the administrator.';
      window.dispatchEvent(new CustomEvent('learninghub:session-expired', {
        detail: { message },
      }));
      throw new LearningApiError(message, 403, undefined, body.code);
    }
    throw new LearningApiError(body?.message || 'Your account is not authorized for this Learning Hub. Contact your administrator.', 403, undefined, body?.code);
  }
  if (!response.ok) {
    const body = await readErrorBody(response);
    throw new LearningApiError(body?.message || `Learning Hub API request failed (${response.status}).`, response.status, undefined, body?.code);
  }

  if (response.status === 204) return null;
  try {
    return await response.json();
  } catch (error) {
    throw new LearningApiError('The Learning Hub API returned an unreadable response.', response.status, error);
  }
}

async function demoAuthRequest(path, options = {}) {
  if (!baseUrl) {
    throw new LearningApiError('Demo sign-in requires VITE_API_BASE_URL to point to the Learning Hub API.', 503);
  }
  const endpoint = demoAuthPaths[path];
  if (!endpoint) throw new Error('Unknown demo authentication operation.');
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  if (options.body) headers.set('Content-Type', 'application/json');
  const apiBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  let response;
  try {
    response = await fetch(new URL(endpoint, apiBase), {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch (error) {
    throw new LearningApiError('Unable to reach the Learning Hub sign-in service.', 0, error);
  }
  const body = await readErrorBody(response);
  if (!response.ok) {
    throw new LearningApiError(body?.message || `Demo sign-in failed (${response.status}).`, response.status, undefined, body?.code);
  }
  return body;
}

function isDemoUser(user) {
  return user && typeof user.userId === 'string'
    && typeof user.email === 'string'
    && typeof user.displayName === 'string'
    && applicationRoles.has(user.role);
}

export async function getDemoAuthConfiguration() {
  if (!baseUrl) {
    throw new LearningApiError('Demo sign-in requires VITE_API_BASE_URL to point to the Learning Hub API.', 503);
  }
  const result = await demoAuthRequest('config', { method: 'GET' });
  if (!result || typeof result.enabled !== 'boolean') {
    throw new LearningApiError('The Learning Hub API returned invalid demo-auth configuration.', 502);
  }
  return result;
}

export async function restoreDemoSession() {
  if (!baseUrl) return null;
  try {
    const result = await demoAuthRequest('session', { method: 'GET' });
    if (!isDemoUser(result?.user)) {
      throw new LearningApiError('The Learning Hub API returned an invalid demo session.', 502);
    }
    demoSessionActive = true;
    return result.user;
  } catch (error) {
    demoSessionActive = false;
    if (error.status === 401 || error.status === 403) return null;
    throw error;
  }
}

export async function signInWithDemo(email, password, role) {
  const result = await demoAuthRequest('login', {
    method: 'POST',
    body: JSON.stringify({ email, password, role }),
  });
  if (!isDemoUser(result?.user)) {
    throw new LearningApiError('The Learning Hub API returned an invalid demo account.', 502);
  }
  demoSessionActive = true;
  return result.user;
}

export async function registerDemoAccount(displayName, email, password) {
  const result = await demoAuthRequest('register', {
    method: 'POST',
    body: JSON.stringify({ displayName, email, password }),
  });
  if (!isDemoUser(result?.user) || result.user.role !== 'Student') {
    throw new LearningApiError('The Learning Hub API returned an invalid demo account.', 502);
  }
  return result.user;
}

export async function signOutFromDemo() {
  await demoAuthRequest('logout', { method: 'POST' });
  demoSessionActive = false;
}

async function readErrorBody(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function getCurrentUser() {
  const result = await apiRequest('api/me');
  if (!result || typeof result !== 'object'
    || typeof result.userId !== 'string'
    || typeof result.email !== 'string'
    || typeof result.displayName !== 'string'
    || !applicationRoles.has(result.role)) {
    throw new Error('The Learning Hub API returned an invalid user profile. Contact your administrator.');
  }
  return result;
}

export async function getManagedUsers() {
  const result = await apiRequest('api/admin/users');
  if (!Array.isArray(result) || result.some((user) => (
    !user || typeof user.userId !== 'string'
    || typeof user.email !== 'string'
    || typeof user.displayName !== 'string'
    || !['Student', 'Instructor', 'Administrator', null].includes(user.role)
    || !['Pending', 'Active', 'Disabled'].includes(user.status)
  ))) {
    throw new Error('The Learning Hub API returned an invalid user directory.');
  }
  return result;
}

export async function updateManagedUser(userId, { role, status }) {
  const result = await apiRequest(`api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ role, status }),
  });
  if (!result || typeof result !== 'object'
    || result.userId !== userId
    || !['Student', 'Instructor', 'Administrator'].includes(result.role)
    || !['Active', 'Disabled'].includes(result.status)) {
    throw new Error('The Learning Hub API returned an invalid user update response.');
  }
  return result;
}

export async function updateCurrentUserProfile(profile) {
  const result = await apiRequest('api/me/profile', {
    method: 'PATCH',
    body: JSON.stringify(profile),
  });
  if (!result || typeof result !== 'object'
    || typeof result.displayName !== 'string') {
    throw new Error('The Learning Hub API returned an invalid profile response.');
  }
  return result;
}

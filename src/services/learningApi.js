import { getApiAccessToken } from './auth.js';

const baseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const applicationRoles = new Set(['Student', 'Instructor', 'Administrator']);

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

export async function apiRequest(path, options = {}) {
  if (!baseUrl) {
    throw new Error('The Learning Hub API is not configured. Set VITE_API_BASE_URL before signing in.');
  }

  const accessToken = await getApiAccessToken();
  const headers = new Headers(options.headers || {});
  headers.set('Accept', 'application/json');
  headers.set('Authorization', `Bearer ${accessToken}`);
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

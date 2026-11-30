import { getApiAccessToken } from './auth.js';

const baseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const applicationRoles = new Set(['Student', 'Instructor', 'Administrator']);

export class LearningApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'LearningApiError';
    this.status = status;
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
  const response = await fetch(new URL(normalizedPath, apiBase), {
    ...options,
    headers,
  });

  if (response.status === 401) {
    throw new LearningApiError('Your sign-in session has expired. Sign in again to continue.', 401);
  }
  if (response.status === 403) {
    throw new LearningApiError('Your account is not authorized for this Learning Hub. Contact your administrator.', 403);
  }
  if (!response.ok) {
    throw new LearningApiError(`Learning Hub API request failed (${response.status}).`, response.status);
  }

  if (response.status === 204) return null;
  return response.json();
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

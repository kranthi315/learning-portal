import { AuthenticationError, requireBearerToken, validateAccessToken } from './auth.js';
import {
  getActiveDemoUserPrincipal, getDemoSessionToken, isDemoAuthEnabled, verifyDemoSessionToken,
} from './demoAuth.js';
import { requireAllowedOrigin } from './http.js';
import { requireActiveUser } from './identity.js';

export async function authenticateRequest(request) {
  const authorization = request.headers.get('authorization');
  if (authorization) return validateAccessToken(requireBearerToken(request));

  const demoToken = getDemoSessionToken(request);
  if (demoToken) {
    if (!isDemoAuthEnabled()) {
      throw new AuthenticationError('Demo sign-in is disabled by the administrator.', 403, 'DEMO_AUTH_DISABLED');
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase())) requireAllowedOrigin(request);
    const tokenPrincipal = verifyDemoSessionToken(demoToken);
    return getActiveDemoUserPrincipal(tokenPrincipal.userId);
  }
  throw new AuthenticationError('A valid sign-in session is required.');
}

export async function requireRole(request, allowedRoles) {
  const principal = await authenticateRequest(request);
  const role = principal.authType === 'demo'
    ? principal.role
    : (await requireActiveUser(principal)).Role;
  assertAllowedRole(role, allowedRoles);
  return principal;
}

export function assertAllowedRole(role, allowedRoles) {
  if (!allowedRoles.includes(role)) {
    const error = new Error('Your account does not have permission to access this resource.');
    error.status = 403;
    error.code = 'ROLE_NOT_AUTHORIZED';
    throw error;
  }
}

import { app } from '@azure/functions';
import { validateAccessToken, requireBearerToken } from '../auth.js';
import { errorResponse, jsonResponse, optionsResponse, readJsonBody } from '../http.js';
import { requireActiveUser, listUsers, updateManagedUser } from '../identity.js';

async function requireAdministrator(request) {
  const principal = await validateAccessToken(requireBearerToken(request));
  const user = await requireActiveUser(principal);
  if (user.Role !== 'Administrator') {
    const error = new Error('Administrator access is required.');
    error.status = 403;
    error.code = 'ADMIN_REQUIRED';
    throw error;
  }
  return principal;
}

app.http('getAdminUsersOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'admin/users',
  handler: async (request) => optionsResponse(request),
});

app.http('getAdminUsers', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'admin/users',
  handler: async (request, context) => {
    try {
      const principal = await requireAdministrator(request);
      return jsonResponse(request, 200, await listUsers(principal.tenantId));
    } catch (error) {
      return errorResponse(request, error, context);
    }
  },
});

app.http('patchAdminUserOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'admin/users/{userId}',
  handler: async (request) => optionsResponse(request),
});

app.http('patchAdminUser', {
  methods: ['PATCH'],
  authLevel: 'anonymous',
  route: 'admin/users/{userId}',
  handler: async (request, context) => {
    try {
      const principal = await requireAdministrator(request);
      const changes = await readJsonBody(request);
      const updatedUser = await updateManagedUser(principal, request.params.userId, changes);
      return jsonResponse(request, 200, updatedUser);
    } catch (error) {
      return errorResponse(request, error, context);
    }
  },
});

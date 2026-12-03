import { app } from '@azure/functions';
import { requireRole } from '../authorize.js';
import { errorResponse, jsonResponse, optionsResponse, readJsonBody } from '../http.js';
import { listDemoUsers, updateDemoManagedUser } from '../demoAuth.js';
import { listUsers, updateManagedUser } from '../identity.js';

async function requireAdministrator(request) {
  return requireRole(request, ['Administrator']);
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
      const users = principal.authType === 'demo'
        ? await listDemoUsers()
        : await listUsers(principal.tenantId);
      return jsonResponse(request, 200, users);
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
      const updatedUser = principal.authType === 'demo'
        ? await updateDemoManagedUser(principal, request.params.userId, changes)
        : await updateManagedUser(principal, request.params.userId, changes);
      return jsonResponse(request, 200, updatedUser);
    } catch (error) {
      return errorResponse(request, error, context);
    }
  },
});

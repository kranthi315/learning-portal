import { app } from '@azure/functions';
import { authenticateRequest } from '../authorize.js';
import { errorResponse, jsonResponse, optionsResponse, readJsonBody } from '../http.js';
import { requireActiveUser, serializeUser, updateUserProfile } from '../identity.js';
import { serializeDemoUser } from '../demoAuth.js';

app.http('meOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'me',
  handler: async (request) => optionsResponse(request),
});

app.http('getAuthMeOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'auth/me',
  handler: async (request) => optionsResponse(request),
});

async function handleGetMe(request, context) {
  try {
    const principal = await authenticateRequest(request);
    if (principal.authType === 'demo') {
      return jsonResponse(request, 200, serializeDemoUser(principal));
    }
    const user = await requireActiveUser(principal);
    return jsonResponse(request, 200, serializeUser(user));
  } catch (error) {
    return errorResponse(request, error, context);
  }
}

app.http('getMe', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'me',
  handler: handleGetMe,
});

app.http('getAuthMe', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'auth/me',
  handler: handleGetMe,
});

app.http('patchMeProfileOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'me/profile',
  handler: async (request) => optionsResponse(request),
});

app.http('patchMeProfile', {
  methods: ['PATCH'],
  authLevel: 'anonymous',
  route: 'me/profile',
  handler: async (request, context) => {
    try {
      const principal = await authenticateRequest(request);
      if (principal.authType === 'demo') {
        const error = new Error('Demo profile changes are not persisted.');
        error.status = 403;
        error.code = 'DEMO_PROFILE_UNAVAILABLE';
        throw error;
      }
      const body = await readJsonBody(request);
      const user = await updateUserProfile(principal, body);
      return jsonResponse(request, 200, user);
    } catch (error) {
      return errorResponse(request, error, context);
    }
  },
});

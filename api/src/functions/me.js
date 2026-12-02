import { app } from '@azure/functions';
import { validateAccessToken, requireBearerToken } from '../auth.js';
import { errorResponse, jsonResponse, optionsResponse, readJsonBody } from '../http.js';
import { requireActiveUser, serializeUser, updateUserProfile } from '../identity.js';

async function authenticate(request) {
  return validateAccessToken(requireBearerToken(request));
}

app.http('meOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'me',
  handler: async (request) => optionsResponse(request),
});

app.http('getMe', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'me',
  handler: async (request, context) => {
    try {
      const principal = await authenticate(request);
      const user = await requireActiveUser(principal);
      return jsonResponse(request, 200, serializeUser(user));
    } catch (error) {
      return errorResponse(request, error, context);
    }
  },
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
      const principal = await authenticate(request);
      const body = await readJsonBody(request);
      const user = await updateUserProfile(principal, body);
      return jsonResponse(request, 200, user);
    } catch (error) {
      return errorResponse(request, error, context);
    }
  },
});

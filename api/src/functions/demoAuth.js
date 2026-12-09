import { app } from '@azure/functions';
import {
  errorResponse, jsonResponse, optionsResponse, readJsonBody, requireAllowedOrigin,
} from '../http.js';
import {
  createDemoSessionToken,
  expiredSessionCookie,
  getActiveDemoUserPrincipal,
  getDemoSessionToken,
  isDemoAuthEnabled,
  registerDemoStudent,
  sessionCookie,
  verifyDemoCredentials,
  verifyDemoSessionToken,
} from '../demoAuth.js';

function configurationResponse(request) {
  return jsonResponse(request, 200, { enabled: isDemoAuthEnabled() });
}

function requireDemoAuth() {
  if (!isDemoAuthEnabled()) {
    const error = new Error('Demo sign-in is disabled or not configured by the administrator.');
    error.status = 403;
    error.code = 'DEMO_AUTH_DISABLED';
    throw error;
  }
}

app.http('demoAuthConfigOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'demo-auth/config',
  handler: async (request) => optionsResponse(request),
});

app.http('demoAuthConfig', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'demo-auth/config',
  handler: async (request) => configurationResponse(request),
});

app.http('demoLoginOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'demo-auth/login',
  handler: async (request) => optionsResponse(request),
});

app.http('demoLoginAuthOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'auth/demo/login',
  handler: async (request) => optionsResponse(request),
});

async function handleDemoLogin(request, context) {
  try {
    requireAllowedOrigin(request);
    requireDemoAuth();
    const body = await readJsonBody(request);
    if (!body || typeof body.email !== 'string' || body.email.length > 320
      || typeof body.password !== 'string' || body.password.length > 128
      || (body.role !== undefined && typeof body.role !== 'string')) {
      const error = new Error('Enter a valid demo email, password, and role.');
      error.status = 400;
      error.code = 'INVALID_DEMO_LOGIN';
      throw error;
    }

    const user = await verifyDemoCredentials(body.email, body.password, body.role);
    const token = createDemoSessionToken(user, process.env.DEMO_AUTH_TOKEN_SECRET);
    return jsonResponse(request, 200, { user }, {
      'Set-Cookie': sessionCookie(request, token),
    });
  } catch (error) {
    return errorResponse(request, error, context);
  }
}

app.http('demoLogin', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'demo-auth/login',
  handler: handleDemoLogin,
});

app.http('demoLoginAuth', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'auth/demo/login',
  handler: handleDemoLogin,
});

app.http('demoRegistrationOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'demo-auth/register',
  handler: async (request) => optionsResponse(request),
});

app.http('demoRegistrationAuthOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'auth/demo/register',
  handler: async (request) => optionsResponse(request),
});

async function handleDemoRegistration(request, context) {
  try {
    requireAllowedOrigin(request);
    requireDemoAuth();
    const body = await readJsonBody(request);
    if (!body || typeof body.email !== 'string'
      || typeof body.password !== 'string'
      || typeof body.displayName !== 'string') {
      const error = new Error('Enter your name, personal email, and password.');
      error.status = 400;
      error.code = 'INVALID_DEMO_REGISTRATION';
      throw error;
    }

    const user = await registerDemoStudent(body.email, body.password, body.displayName);
    return jsonResponse(request, 201, { user });
  } catch (error) {
    return errorResponse(request, error, context);
  }
}

app.http('demoRegistration', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'demo-auth/register',
  handler: handleDemoRegistration,
});

app.http('demoRegistrationAuth', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'auth/demo/register',
  handler: handleDemoRegistration,
});

app.http('demoSessionOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'demo-auth/session',
  handler: async (request) => optionsResponse(request),
});

app.http('demoSession', {
  methods: ['GET'],
  authLevel: 'anonymous',
  route: 'demo-auth/session',
  handler: async (request, context) => {
    try {
      requireDemoAuth();
      const session = verifyDemoSessionToken(getDemoSessionToken(request));
      const user = await getActiveDemoUserPrincipal(session.userId);
      return jsonResponse(request, 200, { user });
    } catch (error) {
      const response = errorResponse(request, error, context);
      if (response.status === 401 || response.status === 403) {
        response.headers['Set-Cookie'] = expiredSessionCookie(request);
      }
      return response;
    }
  },
});

app.http('demoLogoutOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'demo-auth/logout',
  handler: async (request) => optionsResponse(request),
});

app.http('authLogoutOptions', {
  methods: ['OPTIONS'],
  authLevel: 'anonymous',
  route: 'auth/logout',
  handler: async (request) => optionsResponse(request),
});

async function handleDemoLogout(request, context) {
  try {
    requireAllowedOrigin(request);
    return jsonResponse(request, 200, { signedOut: true }, {
      'Set-Cookie': expiredSessionCookie(request),
    });
  } catch (error) {
    return errorResponse(request, error, context);
  }
}

app.http('demoLogout', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'demo-auth/logout',
  handler: handleDemoLogout,
});

app.http('authLogout', {
  methods: ['POST'],
  authLevel: 'anonymous',
  route: 'auth/logout',
  handler: handleDemoLogout,
});

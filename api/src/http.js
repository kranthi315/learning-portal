const allowedOrigins = (process.env.API_ALLOWED_ORIGINS || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

function corsHeaders(request) {
  const origin = request.headers.get('origin');
  const headers = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  if (origin && allowedOrigins.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    headers['Access-Control-Allow-Methods'] = 'GET, PATCH, POST, OPTIONS';
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

export function jsonResponse(request, status, body, extraHeaders = {}) {
  return {
    status,
    headers: { ...corsHeaders(request), ...extraHeaders },
    jsonBody: body,
  };
}

export function optionsResponse(request) {
  return {
    status: 204,
    headers: corsHeaders(request),
  };
}

export function requireAllowedOrigin(request, origins = allowedOrigins) {
  const origin = request.headers.get('origin');
  if (!origin || !origins.includes(origin)) {
    const error = new Error('This browser origin is not allowed to perform the requested operation.');
    error.status = 403;
    error.code = 'ORIGIN_NOT_ALLOWED';
    throw error;
  }
}

export async function readJsonBody(request) {
  try {
    return await request.json();
  } catch {
    const error = new Error('The request body must be valid JSON.');
    error.status = 400;
    error.code = 'INVALID_JSON';
    throw error;
  }
}

export function errorResponse(request, error, context) {
  if (error?.status && error.status < 500) {
    return jsonResponse(request, error.status, { code: error.code || 'REQUEST_DENIED', message: error.message });
  }
  context.error('Learning Hub API request failed.', {
    code: error?.code || 'INTERNAL_ERROR',
    message: error?.message || 'Unknown server error',
  });
  const status = error?.status === 503 ? 503 : 500;
  return jsonResponse(request, status, {
    code: error?.code || 'INTERNAL_ERROR',
    message: status === 503 ? 'The Learning Hub service is not configured or is temporarily unavailable.' : 'The Learning Hub service could not complete the request.',
  });
}

import { InteractionRequiredAuthError, PublicClientApplication } from '@azure/msal-browser';

const clientId = import.meta.env.VITE_ENTRA_CLIENT_ID?.trim();
const authority = import.meta.env.VITE_ENTRA_AUTHORITY?.trim();
const apiScope = import.meta.env.VITE_ENTRA_API_SCOPE?.trim();
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
const redirectUri = import.meta.env.VITE_ENTRA_REDIRECT_URI?.trim() || window.location.origin;

let client;
let initialization;

export function getAuthConfigurationError() {
  if (!clientId) return 'Sign-in is not configured. Set VITE_ENTRA_CLIENT_ID for this deployment.';
  if (!authority) return 'Sign-in is not configured. Set VITE_ENTRA_AUTHORITY to your organization’s Entra authority.';
  if (!apiBaseUrl) return 'Sign-in is unavailable until VITE_API_BASE_URL is configured for the Learning Hub API.';
  if (!apiScope) return 'Sign-in is unavailable until VITE_ENTRA_API_SCOPE is configured for the Learning Hub API.';
  return '';
}

function getClient() {
  const configurationError = getAuthConfigurationError();
  if (configurationError) throw new Error(configurationError);

  client ||= new PublicClientApplication({
    auth: {
      clientId,
      authority,
      redirectUri,
      postLogoutRedirectUri: redirectUri,
    },
    cache: {
      cacheLocation: 'sessionStorage',
    },
  });

  return client;
}

export function initializeAuth() {
  initialization ||= (async () => {
    const application = getClient();
    await application.initialize();
    const redirectResult = await application.handleRedirectPromise();
    const account = redirectResult?.account || application.getAllAccounts()[0] || null;
    if (account) application.setActiveAccount(account);
    return account;
  })();
  return initialization;
}

export async function signInWithMicrosoft(email) {
  const application = getClient();
  const scopes = ['openid', 'profile', 'email'];
  if (apiScope) scopes.push(apiScope);
  await application.loginRedirect({
    scopes,
    ...(email ? { loginHint: email } : {}),
  });
}

export async function signOutFromMicrosoft() {
  const application = getClient();
  const account = application.getActiveAccount();
  await application.logoutRedirect(account ? { account, postLogoutRedirectUri: redirectUri } : { postLogoutRedirectUri: redirectUri });
}

export async function getApiAccessToken() {
  if (!apiScope) {
    throw new Error('API access is not configured. Set VITE_ENTRA_API_SCOPE for the Learning Hub API.');
  }
  const application = getClient();
  const account = application.getActiveAccount();
  if (!account) throw new Error('Sign in before calling the Learning Hub API.');

  try {
    const result = await application.acquireTokenSilent({ account, scopes: [apiScope] });
    return result.accessToken;
  } catch (error) {
    if (error instanceof InteractionRequiredAuthError) {
      await application.acquireTokenRedirect({ account, scopes: [apiScope] });
      throw new Error('Redirecting to Microsoft to complete sign-in.');
    }
    throw error;
  }
}

export function getPasswordResetUrl() {
  return import.meta.env.VITE_ENTRA_PASSWORD_RESET_URL?.trim()
    || 'https://passwordreset.microsoftonline.com/';
}

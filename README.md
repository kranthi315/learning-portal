# Microsoft Learning Hub

A responsive React/Vite learning portal prototype. It is not an official Microsoft product. Course, assignment, assessment, certification, instructor, and reporting data remain sample/local prototype data; this repository does not include an LMS backend or Azure infrastructure.

## Run locally

```powershell
npm install
npm run dev
```

The application has no demo sign-in or password fallback. Authentication is unavailable until an Entra single-page application and a protected Learning Hub API are configured. The user enters their organizational email as a sign-in hint, then enters credentials only on Microsoft's hosted sign-in page. The application does not collect or store passwords.

## Configure Microsoft Entra and the Learning Hub API

Copy `.env.example` to `.env.local` and configure the values for your deployment:

```env
VITE_ENTRA_CLIENT_ID=
VITE_ENTRA_AUTHORITY=https://login.microsoftonline.com/organizations
VITE_ENTRA_REDIRECT_URI=http://localhost:5173
VITE_API_BASE_URL=
VITE_ENTRA_API_SCOPE=
VITE_ENTRA_PASSWORD_RESET_URL=
```

- Register the SPA redirect URI in Entra and use the correct authority for your organization's identity configuration. The `organizations` authority allows organizational accounts from multiple tenants to reach the identity provider; it does **not** authorize them to use the Learning Hub.
- Expose a delegated API scope (for example `api://<API-APPLICATION-ID>/access_as_user`) and set it as `VITE_ENTRA_API_SCOPE`. This is a public scope identifier, not a secret.
- `VITE_API_BASE_URL` must be the HTTPS origin/path of the Learning Hub API. The frontend calls `GET /api/me` after sign-in and expects JSON containing `userId`, `email`, `displayName`, and a server-assigned `role` (`Student`, `Instructor`, or `Administrator`). Profile updates use `PATCH /api/me/profile`.
- The API must validate token signature, issuer, audience, tenant, expiry, and required claims; enforce a tenant allowlist/business access policy; map the validated Entra identity to an application user and role on the server; and authorize every operation. Do not trust browser state or an email/login hint for access decisions. Provisioning must not grant an administrator role based on user input.
- `VITE_ENTRA_PASSWORD_RESET_URL` is optional. When unset, the recovery link points to Microsoft's password-reset service. This does not claim that a reset email was sent; the organization's self-service password-reset policy must be configured at the identity provider.
- Do not put client secrets, API keys, certificates, or other secrets in Vite environment variables. `VITE_*` values are shipped to browsers.

MSAL stores its browser token cache in `sessionStorage`. There is no Remember Me option, password storage, localStorage token persistence, client-side authentication bypass, or role selector. The app fails closed when configuration is missing or the API cannot return a valid user profile. The API implementation and tenant/application configuration are not included here, so the presence of the frontend code alone does not provide production authentication.

## Prototype boundary

The learning portal screens still include sample content and browser-local learning interactions. Assignment file contents are not uploaded to a service, and user management, instructor actions, grading, notifications, certificates, and reports are not backed by APIs. A successful Entra sign-in is not sufficient to access the portal: the configured API must authorize the identity and return its application profile. Replace sample workflows with server-backed operations before using this for real learners.

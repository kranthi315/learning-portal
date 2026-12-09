# Microsoft Learning Hub

A React/Vite learning portal prototype with Microsoft Entra redirect sign-in and an Azure Functions API foundation. It is not an official Microsoft product. Visitors can explore the existing portal immediately in a no-login Guest Demo Preview using the approved colleague directory in `src/data.js` as display-only local demo data. The profile menu switches between Student, Instructor, and Administrator interface previews; those previews do not authenticate the guest, create colleague accounts, or grant protected API privileges. Organization and API-backed demo sign-in remain available separately. Most learning content and workflows are still sample/local data; this repository does not implement course, assignment, assessment, certification, reporting, or background-job APIs.

## Local development

```powershell
npm install
npm run dev
npm test
```

Organizational sign-in uses Microsoft Entra hosted redirect authentication through MSAL and is opened from the guest profile menu under **Sign in with an account**. API-backed demo sign-in is also available on that sign-in page; it uses bcrypt hashes from Azure SQL and an HTTP-only, signed, one-hour session cookie. Demo credentials and server roles are never trusted or stored in React. API-backed demo sign-in is off unless the API administrator enables it, and production additionally requires `DEMO_AUTH_ALLOW_PRODUCTION=true`. These fixed demo accounts are for temporary previews only; do not grant them access to real learner data and disable them when the demonstration ends.

For the API:

```powershell
npm ci --prefix api
npm --prefix api test
```

Run the Functions host with Azure Functions Core Tools from the `api` directory after copying `local.settings.example.json` to the untracked `local.settings.json`. Set `SQL_SERVER` and `SQL_DATABASE`, then apply both `api/sql/001-create-learning-hub-users.sql` and `api/sql/002-create-demo-auth-users.sql` to a development Azure SQL database. Local SQL access uses the Azure CLI/Developer CLI credentials available to `mssql`'s Azure default credential chain.

For local demo sign-in:

1. Copy `.env.example` to `.env.local`; keep `VITE_API_BASE_URL=http://localhost:7071`. No `VITE_ENTRA_CLIENT_ID` or other Entra setting is required for demo sign-in.
2. Copy `api/local.settings.example.json` to `api/local.settings.json`, configure SQL, set `DEMO_AUTH_ENABLED` to `true`, and generate a random signing secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. Put the generated value in `DEMO_AUTH_TOKEN_SECRET`. Do not commit `local.settings.json`.
3. Run the Functions API (`npm start --prefix api`) and Vite (`npm run dev`) in separate terminals.
4. Select **Demo Login** and use one of the provisioned accounts: `admin@learninghub.demo` (Admin), `instructor@learninghub.demo` (Instructor), or `student@learninghub.demo` (Student). Use the matching password supplied for the demo accounts.

Migration 002 inserts bcrypt password hashes, not plaintext passwords. Demo sessions expire after one hour. Demo users can be disabled or have their roles changed from the Admin user-management page; role and status changes are reloaded from SQL on every protected API request.

## Azure configuration

### 1. Microsoft Entra app registrations

Use registrations in the workforce tenant(s) that are allowed to access the hub. Do not use a client secret in the SPA.

1. In **Microsoft Entra admin center → Identity → Applications → App registrations**, register the Learning Hub API. Under **Expose an API**, set its Application ID URI and add a delegated scope named `access_as_user`. Under **Manifest**, configure v2 access tokens. Set `API_AUDIENCE` to the API application's client ID (the expected `aud` for v2 tokens). The API validates signature, v2 issuer, audience, tenant, expiry, delegated scope, user object ID, and—when configured—the calling SPA client ID.
2. Register the React SPA separately. Under **Authentication → Add a platform → Single-page application**, add local and deployed redirect URIs. MSAL uses authorization-code flow with PKCE; no client secret belongs in this registration's browser configuration.
3. Under the SPA's **API permissions → Add a permission → My APIs**, add the API's delegated `access_as_user` permission and grant the organization's required consent.
4. On the API registration, configure **Token configuration** optional claims so a usable `email` or `preferred_username` and display name are emitted in access tokens. The API uses `tid` and `oid` as authorization identity; email is profile/display information, not an authorization key.
5. Set the SPA authority to the appropriate tenant-specific authority (or `organizations` only when multi-tenant identity is intended). The API separately enforces the tenant allowlist; an email address or login hint never grants access.

SPA build-time variables (all `VITE_*` values are public):

```env
VITE_ENTRA_CLIENT_ID=<SPA-APPLICATION-CLIENT-ID>
VITE_ENTRA_AUTHORITY=https://login.microsoftonline.com/<TENANT-ID>
VITE_ENTRA_REDIRECT_URI=https://<STATIC-WEB-APP-ORIGIN>
VITE_API_BASE_URL=https://<STATIC-WEB-APP-ORIGIN>
VITE_ENABLE_DEMO_LOGIN=false
VITE_ENTRA_API_SCOPE=api://<API-APPLICATION-ID>/access_as_user
VITE_ENTRA_PASSWORD_RESET_URL=
```

When the Functions API is linked to Static Web Apps and served at `/api`, use the Static Web App origin as `VITE_API_BASE_URL`. For a standalone Function App, use its HTTPS origin and set `API_ALLOWED_ORIGINS` to the exact SPA origin(s). Password recovery has no generic/default destination. If the identity provider's recovery service has actually been configured, set `VITE_ENTRA_PASSWORD_RESET_URL` to its approved HTTPS URL (for example, the configured External ID recovery user flow). Until then, the app directs users to their administrator and does not claim to initiate or complete a reset.

### 2. Azure Functions and Azure SQL

Create a **Function App** using the Node.js v4 programming model, deploy `api/`, and configure these Function App settings under **Settings → Environment variables**:

```text
API_ALLOWED_TENANT_IDS=<comma-separated tenant GUIDs>
API_AUDIENCE=<API-APPLICATION-CLIENT-ID>
API_REQUIRED_SCOPE=access_as_user
API_ALLOWED_CLIENT_IDS=<SPA-APPLICATION-CLIENT-ID>
API_ALLOWED_ORIGINS=<exact Static Web App origins>
SQL_SERVER=<server-name>.database.windows.net
SQL_DATABASE=<database-name>
AZURE_CLIENT_ID=<USER-ASSIGNED-MANAGED-IDENTITY-CLIENT-ID>
AzureWebJobsStorage__accountName=<storage-account-name>
AzureWebJobsStorage__credential=managedidentity
AzureWebJobsStorage__clientId=<USER-ASSIGNED-MANAGED-IDENTITY-CLIENT-ID>
DEMO_AUTH_ENABLED=false
DEMO_AUTH_ALLOW_PRODUCTION=false
DEMO_AUTH_TOKEN_SECRET=<random-secret-of-at-least-32-bytes>
```

Attach the user-assigned managed identity to the Function App and set `AZURE_CLIENT_ID` and `AzureWebJobsStorage__clientId` to that identity's client ID. In Azure SQL, configure a Microsoft Entra administrator, apply the schema, and create a contained database user for the managed identity with only the required object-level permissions shown below. Configure network access/private endpoints for the Function App and SQL; do not enable broad public SQL access. No SQL password, client secret, or Storage key belongs in source control or frontend configuration.

Apply `api/sql/001-create-learning-hub-users.sql` and `api/sql/002-create-demo-auth-users.sql`. The API validates Entra bearer tokens itself. Demo authentication is a separate, signed-cookie path and is disabled by default; enabling it in production requires both `DEMO_AUTH_ENABLED=true` and an explicit administrator-set `DEMO_AUTH_ALLOW_PRODUCTION=true`. Its signing secret must be a deployment secret and must never be exposed in a `VITE_*` setting. HTTP triggers use Functions `authLevel: anonymous` so that callers can reach the handlers, but every protected handler validates the Entra token or demo cookie and checks authorization server-side. Do not remove that validation or rely on client-side role navigation.

Migration 002 seeds `admin@learninghub.demo` (`Administrator`), `instructor@learninghub.demo` (`Instructor`), and `student@learninghub.demo` (`Student`) using bcrypt hashes only. Reapplying it resets these three temporary accounts to their bundled demo passwords, roles, and active status; do not use these accounts for real learner data or reuse their passwords elsewhere. The role and password-to-hash pairs are covered by the API test suite.

From a SQL administrator connection, create the Function App identity in the database and grant the access required by the current API:

```sql
CREATE USER [<USER-ASSIGNED-MANAGED-IDENTITY-NAME>] FROM EXTERNAL PROVIDER;
GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.LearningHubUsers TO [<USER-ASSIGNED-MANAGED-IDENTITY-NAME>];
GRANT INSERT ON OBJECT::dbo.LearningHubUserAccessAudit TO [<USER-ASSIGNED-MANAGED-IDENTITY-NAME>];
GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.LearningHubDemoUsers TO [<USER-ASSIGNED-MANAGED-IDENTITY-NAME>];
GRANT INSERT ON OBJECT::dbo.LearningHubDemoUserAccessAudit TO [<USER-ASSIGNED-MANAGED-IDENTITY-NAME>];
```

For the production Function App identity `learninghubportal-uami`, the focused, idempotent registration grant and permission check are also available in `api/sql/003-grant-demo-registration-permissions.sql`. Run it against `learning-portal-DB` as a SQL administrator after applying migration 002. It verifies the demo-user table exists, creates the contained identity user only if missing, grants only the `SELECT` and `INSERT` permissions needed for registration/login, and returns the explicit grant check. Expect `DemoUsersTableExists`, `HasSelectGrant`, and `HasInsertGrant` to each be `1`.

Grant the user-assigned identity `Storage Blob Data Contributor` on the deployment storage account, and the required least-privilege roles for host storage. Use managed-identity-based host storage settings; do not paste storage keys into this repository.

### 3. User approval and roles

The first successful Entra authentication creates a `Pending` directory row only; it grants no portal access. An administrator must review and approve accounts through **User management**, assigning `Student`, `Instructor`, or `Administrator`. For initial bootstrap only, a trusted SQL operator must verify the tenant ID and object ID from Entra, then update the exact matching pending row:

```sql
UPDATE dbo.LearningHubUsers
SET Role = 'Administrator', Status = 'Active', UpdatedAt = SYSUTCDATETIME()
WHERE TenantId = '<VERIFIED-TENANT-GUID>'
  AND EntraObjectId = '<VERIFIED-OBJECT-GUID>'
  AND Status = 'Pending';
```

Confirm exactly one row changed. Never bootstrap by email alone. The administrator API cannot promote an unapproved caller or change the current administrator's own access.

The implemented API surface is:

The backend's OpenAPI 3.1 JSON specification is available at [api/openapi.json](./api/openapi.json). It documents the current Azure Functions HTTP routes and auth schemes. It is a static specification file; the API does not currently serve Swagger UI or an `/openapi.json` route.

| Method | Route | Access |
|---|---|---|
| `GET` | `/api/demo-auth/config` | Public; reports whether demo sign-in is enabled |
| `POST` | `/api/auth/demo/login` | Demo account credentials verified by the API; sets an HTTP-only session cookie |
| `POST` | `/api/auth/demo/register` | Creates a personal-email demo Student account with a bcrypt password hash; sign in separately |
| `GET` | `/api/demo-auth/session` | Valid, unexpired demo cookie and active SQL account |
| `POST` | `/api/auth/logout` | Clears the demo session cookie |
| `GET` | `/api/auth/me` | Valid Entra bearer token or demo cookie; active account |
| `PATCH` | `/api/me/profile` | Active Entra account; demo profile edits are not persisted |
| `GET` | `/api/admin/users` | Active Administrator from Entra or demo account; returns that identity directory |
| `PATCH` | `/api/admin/users/{userId}` | Active Administrator; role/status changes are server-validated and audited |

Profile and role updates are parameterized Azure SQL operations. Demo account passwords are bcrypt hashes in `LearningHubDemoUsers`; demo administrator updates are recorded in `LearningHubDemoUserAccessAudit`. A person can register using any syntactically valid email domain, including personal email providers. Registration always assigns `Student` on the server and requires a password of at least 12 characters and at most 72 UTF-8 bytes; it does not verify control of the email address, so use only for the temporary demo and never reuse a real account password. Admin and Instructor accounts remain pre-provisioned and cannot be self-selected. The browser does not set the caller's role. The Admin user-management API checks Administrator permissions server-side. Instructor course/assignment/assessment management and other remaining LMS operations are UI prototypes backed by sample data, not implemented protected APIs yet.

The former `/api/demo-auth/login`, `/api/demo-auth/register`, `/api/demo-auth/logout`, and `/api/me` paths remain available for existing clients.

### 4. Static Web Apps and deployment

`public/staticwebapp.config.json` is copied into the Vite `dist/` output and supplies the SPA fallback and basic security headers. Configure the Static Web App to build the React app (`npm run build`, output `dist`) and link/deploy the Functions API from `api/`. Set the SPA build variables in the Static Web App's build workflow/environment and the API settings in the Function App.

The repository currently also contains a legacy Azure App Service deployment workflow. It is not a Static Web Apps/Functions deployment pipeline. Migrating that workflow requires the destination Static Web App and its GitHub deployment secret; neither is configured in this workspace. Do not treat a successful React build or Git push as an Azure authentication deployment.

The existing App Service workflow has the portal's public Entra client ID, tenant-specific authority, API scope, and exact redirect URI configured as Vite build environment values. Its `VITE_API_BASE_URL` points to the deployed Functions API origin. A missing or incorrect API URL keeps application sign-in disabled after the Entra redirect because the portal must retrieve the server-authorized role. Register the exact redirect URI shown in `.github/workflows/main_my-webapp-dcb92885.yml` as a **Single-page application** redirect URI in Entra.

The current App Service workflow sets `VITE_API_BASE_URL=https://learninghubportal-g0atf2bmfnagb8fe.westeurope-01.azurewebsites.net` and `VITE_ENABLE_DEMO_LOGIN=true`; these Vite values are public build-time settings, not secrets. The flag only makes Demo Login the default tab. The tab remains disabled until `/api/demo-auth/config` confirms the server has enabled demo auth; if the API cannot be reached, the login page reports that separately instead of implying the administrator disabled the feature. In production, the backend additionally requires `DEMO_AUTH_ALLOW_PRODUCTION=true` and a valid signing secret. Demo sign-in does not require `VITE_ENTRA_CLIENT_ID`; the organization tab continues to use Entra separately.

The Function App target is subscription `142ff277-23b0-4aa7-a1a9-3c5aed1ff1bb`, resource group `rg-learning-portal`, app `learninghubportal`. Set `DEMO_AUTH_ENABLED=true`, `DEMO_AUTH_ALLOW_PRODUCTION=true`, and a server-only `DEMO_AUTH_TOKEN_SECRET` of at least 32 bytes on the Function App for temporary production demo access. Configure `SQL_SERVER=learningportalserver1.database.windows.net`, `SQL_DATABASE=learning-portal-DB`, and `API_ALLOWED_ORIGINS` to the exact portal origin; enable matching Function App CORS. Before deploying to Flex Consumption, create the private `app-package-learninghubportal` blob container in the Function App storage account and grant `learninghubportal-uami` blob access for deployment and host storage. The Function App workflow configures the container endpoint, Node.js 22 runtime, 2,048 MB instance memory, a 40-instance maximum, managed-identity host storage, SQL connection settings, Entra tenant/audience, allowed portal origin, CORS, and demo-auth settings. If `DEMO_AUTH_TOKEN_SECRET` is missing or shorter than 32 bytes, the workflow generates a random server-side value and preserves it on subsequent deployments. Apply both SQL migrations and grant the Function App managed identity `SELECT, INSERT, UPDATE` on `dbo.LearningHubDemoUsers` for sign-in, self-registration, and user management. Keep demo accounts away from real learner data and disable production demo authentication when the preview ends.

To test personal-email registration locally:

1. Copy `.env.example` to `.env.local`; set `VITE_API_BASE_URL=http://localhost:7071` and `VITE_ENABLE_DEMO_LOGIN=true`. Entra variables may remain empty for demo-only use.
2. Copy `api/local.settings.example.json` to `api/local.settings.json`; set `SQL_SERVER`, `SQL_DATABASE`, `DEMO_AUTH_ENABLED=true`, and a random `DEMO_AUTH_TOKEN_SECRET` of at least 32 bytes. Keep production enablement false locally.
3. Apply `api/sql/001-create-learning-hub-users.sql` and `api/sql/002-create-demo-auth-users.sql` to the development SQL database, and grant the local developer identity the permissions listed above.
4. Run `npm ci` and `npm start` in `api/`, then run `npm install` and `npm run dev` in the portal root.
5. Select **Demo Login → Sign in** and choose the matching role for one of the seeded demo addresses above. Confirm the role-specific navigation; try opening **Admin dashboard** or **Instructor dashboard** with a Student account and confirm access is denied. Use **Sign out** to end the HTTP-only session. To check self-registration separately, select **Create account** and use a personal address, a name, and a password of at least 12 characters (maximum 72 UTF-8 bytes); the new account receives Student access. Then sign out and sign in with that address.

For deployment, set `VITE_API_BASE_URL` and `VITE_ENABLE_DEMO_LOGIN=true` in the frontend build workflow before building. Configure the Function App values above, deploy the API, and verify `GET https://learninghubportal-g0atf2bmfnagb8fe.westeurope-01.azurewebsites.net/api/demo-auth/config` returns `{"enabled":true}`. Then deploy/rebuild the frontend, hard-refresh the portal, create a personal-email Student account, and sign in on the login tab to open the Student dashboard. A successful frontend deployment alone does not mean API sign-in is available.

## Authentication boundaries

- MSAL token cache uses `sessionStorage`; no tokens are written to `localStorage`.
- Demo sessions use a server-signed, `HttpOnly`, `SameSite` cookie with a one-hour expiry; the signing secret is server-only. Demo access is disabled in production unless an administrator explicitly enables it.
- The demo role selector is only a requested-role check. The API resolves the actual role from SQL and reloads it for each protected request; disabled demo users are rejected.
- The server verifies JWT signature via the Entra tenant JWKS, issuer, audience, tenant allowlist, expiry/not-before, v2 token version, required delegated scope, and optional allowed SPA client IDs.
- `GET /api/me` provisions only a pending directory row for a first-time identity. User approval is an administrator decision. Disabled/unapproved users receive 403 and never get an application role.
- Azure SQL uses the Function App managed identity through the driver's Azure default credential flow.
- Configure organization SSPR or an External ID password-reset flow separately. Do not implement app-owned password storage/reset for Entra accounts.
- Terms and privacy links remain labeled pending configuration until approved policy documents are supplied.

Authentication is not live until the tenant registrations, Static Web App, Function App, SQL database, managed identity grants, CORS/origin settings, and deployment settings are configured and end-to-end tested. See [AUTHENTICATION-TEST-REPORT.md](./AUTHENTICATION-TEST-REPORT.md) for what was and was not verified in this workspace.

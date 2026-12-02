# Microsoft Learning Hub

A React/Vite learning portal prototype with Entra redirect sign-in and an Azure Functions API foundation. It is not an official Microsoft product. Most learning content and workflows are still sample/local data; this repository does not implement course, assignment, assessment, certification, reporting, or background-job APIs.

## Local development

```powershell
npm install
npm run dev
npm test
```

The login uses Microsoft Entra hosted redirect authentication through MSAL. The application does not collect passwords, store passwords, offer a Remember Me checkbox, or authenticate through a demo path. Configure a real SPA registration and API before the sign-in button is enabled.

For the API:

```powershell
npm ci --prefix api
npm --prefix api test
```

Run the Functions host with Azure Functions Core Tools from the `api` directory after copying `local.settings.example.json` to the untracked `local.settings.json`. Local SQL access uses the Azure CLI/Developer CLI credentials available to `mssql`'s Azure default credential chain. Apply the schema in `api/sql/001-create-learning-hub-users.sql` to a development Azure SQL database first.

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
AzureWebJobsStorage__accountName=<storage-account-name>
```

Turn on **Function App → Identity → System assigned**. In Azure SQL, configure a Microsoft Entra administrator, apply the schema, and create a contained database user for the Function App identity with only the required object-level permissions shown below. Configure network access/private endpoints for the Function App and SQL; do not enable broad public SQL access. No SQL password, client secret, or Storage key belongs in source control or frontend configuration.

Apply `api/sql/001-create-learning-hub-users.sql`. The API validates Entra bearer tokens itself; its HTTP triggers use Functions `authLevel: anonymous` so that callers can reach the handler, but every protected handler rejects requests without a valid bearer token and authorized server-side role. Do not remove that validation or rely on the client-side role navigation.

From a SQL administrator connection, create the Function App identity in the database and grant the access required by the current API:

```sql
CREATE USER [<FUNCTION-APP-NAME>] FROM EXTERNAL PROVIDER;
GRANT SELECT, INSERT, UPDATE ON OBJECT::dbo.LearningHubUsers TO [<FUNCTION-APP-NAME>];
GRANT INSERT ON OBJECT::dbo.LearningHubUserAccessAudit TO [<FUNCTION-APP-NAME>];
```

The Function App also needs the storage roles required by the chosen Functions host storage configuration. Use managed-identity-based host storage settings and least-privilege storage roles; do not paste storage keys into this repository.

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

| Method | Route | Access |
|---|---|---|
| `GET` | `/api/me` | Valid delegated token and active approved account |
| `PATCH` | `/api/me/profile` | Active account; profile fields only |
| `GET` | `/api/admin/users` | Active Administrator |
| `PATCH` | `/api/admin/users/{userId}` | Active Administrator; sets an allowed role and Active/Disabled state |

Profile and role updates are parameterized Azure SQL operations. The browser does not set the caller's role. Remaining LMS operations are not yet implemented as APIs and still use prototype/sample data.

### 4. Static Web Apps and deployment

`public/staticwebapp.config.json` is copied into the Vite `dist/` output and supplies the SPA fallback and basic security headers. Configure the Static Web App to build the React app (`npm run build`, output `dist`) and link/deploy the Functions API from `api/`. Set the SPA build variables in the Static Web App's build workflow/environment and the API settings in the Function App.

The repository currently also contains a legacy Azure App Service deployment workflow. It is not a Static Web Apps/Functions deployment pipeline. Migrating that workflow requires the destination Static Web App and its GitHub deployment secret; neither is configured in this workspace. Do not treat a successful React build or Git push as an Azure authentication deployment.

## Authentication boundaries

- MSAL token cache uses `sessionStorage`; no tokens are written to `localStorage`.
- The server verifies JWT signature via the Entra tenant JWKS, issuer, audience, tenant allowlist, expiry/not-before, v2 token version, required delegated scope, and optional allowed SPA client IDs.
- `GET /api/me` provisions only a pending directory row for a first-time identity. User approval is an administrator decision. Disabled/unapproved users receive 403 and never get an application role.
- Azure SQL uses the Function App managed identity through the driver's Azure default credential flow.
- Configure organization SSPR or an External ID password-reset flow separately. Do not implement app-owned password storage/reset for Entra accounts.
- Terms and privacy links remain labeled pending configuration until approved policy documents are supplied.

Authentication is not live until the tenant registrations, Static Web App, Function App, SQL database, managed identity grants, CORS/origin settings, and deployment settings are configured and end-to-end tested. See [AUTHENTICATION-TEST-REPORT.md](./AUTHENTICATION-TEST-REPORT.md) for what was and was not verified in this workspace.

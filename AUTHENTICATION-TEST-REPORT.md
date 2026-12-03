# Authentication test report

**Run date:** 2026-12-03
**Environment:** Vite production build; Node.js API unit tests using generated test keys and injected credential lookups. No Entra tenant, deployed Azure Functions host, or Azure SQL database is configured.

| # | Feature | Test scenario | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| 1 | Email validation | Submit an empty email | Accessible required-email error; no redirect | “Enter your organizational email address.” rendered in the associated alert | PASS |
| 2 | Email validation | Submit malformed email | Format error shown; no redirect | “Enter a valid organizational email address.” rendered and input marked invalid | PASS |
| 3 | Organizational sign-in | Enter a valid-format organizational email | Email accepted as a sign-in hint; Microsoft redirect starts when configured | Valid-format input cleared its validation error. Redirect is disabled because Entra/API settings are absent | BLOCKED |
| 4 | Entra password handling | Organizational sign-in | Password is collected only on Microsoft’s hosted page; no app password is stored | Entra mode has no password field; MSAL continues to redirect to Microsoft | PASS (UI/build); live provider BLOCKED |
| 5 | Invalid credentials | Submit invalid organizational credentials | Microsoft identity provider rejects credentials; app shows provider error | Cannot attempt without an Entra app registration and tenant | BLOCKED |
| 6 | Successful sign-in | Authenticate a permitted account and load application profile | Entra redirect completes, API validates token and returns an approved role | No Entra tenant or API endpoint is configured | BLOCKED |
| 7 | Forgot password | Open recovery workflow without configured provider URL | Do not show a fake reset page or generic destination; direct user to administrator | Microsoft SSPR was previously checked and reported the organization's reset is not set up. The generic default URL is removed; UI now shows administrator guidance and only renders a reset link when an explicit provider URL is configured | PASS (unconfigured state) |
| 8 | Password reset | Complete workforce SSPR / External ID recovery | Provider handles and confirms recovery | Microsoft SSPR reported that password reset is not properly set up for this organization and directed the user to contact an administrator | BLOCKED (organization setup) |
| 9 | Remember Me | Check whether persistent-login control exists | Do not offer unsupported persistence; use identity-provider behavior | No Remember Me control; MSAL cache configured for `sessionStorage` | PASS |
| 10 | Session expiration | Reject expired API token and return app to sign-in | Expired token rejected and protected UI removed | API unit test rejects expired JWT; the app handles API 401 globally. Live token renewal/expiry needs Entra/API | BLOCKED (live flow) |
| 11 | Logout | Sign out of app and Microsoft session | Demo logout clears its cookie; Entra logout clears the provider session | Demo API cookie-clearing code is implemented; Entra requires a configured registration and tenant session | BLOCKED (live flow) |
| 12 | Unauthorized user | First-time or disabled account requests access | First-time identity remains Pending; disabled account gets 403; neither receives a role | API provisioning/denial paths are implemented, but SQL is not provisioned to exercise them | BLOCKED (integration) |
| 13 | Student role | Approved Student calls `/api/me` and protected features | Server returns Student role and denies admin endpoints | Requires approved SQL user and configured Entra/API | BLOCKED |
| 14 | Instructor role | Approved Instructor calls role-specific APIs | Server returns Instructor role; admin endpoints remain denied | Requires approved SQL user and configured Entra/API | BLOCKED |
| 15 | Administrator role | Approved Administrator manages users | Server authorizes admin directory and role changes; writes access audit row | Requires SQL schema, managed identity grants, and an approved administrator | BLOCKED |
| 16 | Protected API access | Call API without token, with wrong scope, or wrong role | Reject unauthenticated/unauthorized access independent of browser UI | Unit tests confirm missing bearer, invalid signature, unapproved tenant, wrong audience, expired token, missing scope, and unapproved client are rejected. Live Function/SQL enforcement is not deployed | PASS (validator unit tests); BLOCKED (live API) |
| 17 | API token validation | Validate signed Entra-shaped test JWT and negative cases | Accept only signature/issuer/audience/tenant/lifetime/scope/client matches | Node test suite covers generated RSA test keys and rejection cases | PASS (unit) |
| 18 | Mobile login | Render login at 390 × 844 viewport | Responsive layout without horizontal overflow | Login form rendered at 315 px wide; document width was 375 px (no horizontal overflow) | PASS |
| 19 | Demo login configuration | Demo option without API configuration or explicit enablement | Demo login remains unavailable; Entra flow is not disabled by missing demo settings | Demo mode is reported enabled only with `DEMO_AUTH_ENABLED=true`, a 32-byte signing secret, and production opt-in where applicable | PASS (unit) |
| 20 | Demo credential storage | Inspect provisioned demo accounts | SQL stores bcrypt hashes only; React contains no demo passwords | Migration 002 seeds three roles with bcrypt hashes and no plaintext passwords; all three hashes matched the supplied demo passwords in a local bcrypt check | PASS (hash/config check) |
| 21 | Demo credential verification | Validate password and requested role at API | API checks bcrypt hash and returns the role from SQL; wrong role/password is rejected generically | Unit tests verify valid bcrypt credentials, bad password, role mismatch, and generic denial | PASS (unit) |
| 22 | Demo sessions | Login, expiry, tamper, logout | Signed HTTP-only cookie expires in one hour; malformed, altered, or expired token is rejected | Unit tests cover HMAC signature, expiry, cookie extraction, `HttpOnly`, `SameSite`, and cross-site `Secure` attributes | PASS (unit) |
| 23 | Demo role authorization | Student requests Administrator or Instructor access | Server rejects access regardless of client-selected role | Role authorization tests reject Student for both privileged roles; demo roles are reloaded from SQL for each protected API request | PASS (unit); live DB BLOCKED |
| 24 | Demo account administration | Admin changes a demo user's role/status | Only an active Administrator can update; operation is audited; disabled accounts lose access | Parameterized SQL transaction, self-demotion protection, audit insert, and per-request status lookup are implemented | BLOCKED (SQL integration) |
| 25 | End-to-end demo sign-in | Login as all three demo users and open their dashboards | Each account reaches its server-assigned dashboard; role-restricted API calls remain blocked | Requires applying migration 002, configuring local SQL identity, starting Functions, and setting the signing secret | BLOCKED (environment setup) |

## Validation commands

- `npm run build` — passed; existing bundle-size advisory remains.
- `npm --prefix api test` — 19 API unit tests passed.
- `node --check` over changed API modules — passed.
- Bcrypt verification — all three migration hashes matched the supplied demo passwords.
- Browser smoke check at 390 px — editable organizational email, disabled-demo explanation, and Entra configuration error rendered; enabled demo form was not exercised because no API/SQL environment is configured.

## Not verified

No live Entra sign-in, real demo API login, database session/role lookup, user-management update/audit write, SSPR completion, or deployed API token validation was tested. Demo sign-in requires the setup described in [README.md](./README.md): apply both SQL migrations, configure `DEMO_AUTH_TOKEN_SECRET` and `DEMO_AUTH_ENABLED`, set API CORS origins, and run the Functions API. Production additionally requires explicit `DEMO_AUTH_ALLOW_PRODUCTION=true`.

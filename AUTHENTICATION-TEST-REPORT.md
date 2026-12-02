# Authentication test report

**Run date:** 2026-12-02  
**Environment:** Local Vite frontend; Node.js API JWT unit tests using generated test keys. No Entra tenant, deployed Azure Functions host, or Azure SQL database is configured.

| # | Feature | Test scenario | Expected result | Actual result | Status |
|---|---|---|---|---|---|
| 1 | Email validation | Submit an empty email | Accessible required-email error; no redirect | “Enter your organizational email address.” rendered in the associated alert | PASS |
| 2 | Email validation | Submit malformed email | Format error shown; no redirect | “Enter a valid organizational email address.” rendered and input marked invalid | PASS |
| 3 | Organizational sign-in | Enter a valid-format organizational email | Email accepted as a sign-in hint; Microsoft redirect starts when configured | Valid-format input cleared its validation error. Redirect is disabled because Entra/API settings are absent | BLOCKED |
| 4 | Password handling | Empty password / app password field | Password is collected only on Microsoft’s hosted page; no app password is stored | No password field exists in the app, by design | PASS (not applicable in app) |
| 5 | Invalid credentials | Submit invalid organizational credentials | Microsoft identity provider rejects credentials; app shows provider error | Cannot attempt without an Entra app registration and tenant | BLOCKED |
| 6 | Successful sign-in | Authenticate a permitted account and load application profile | Entra redirect completes, API validates token and returns an approved role | No Entra tenant or API endpoint is configured | BLOCKED |
| 7 | Forgot password | Open recovery workflow without configured provider URL | Do not show a fake reset page or generic destination; direct user to administrator | Microsoft SSPR was previously checked and reported the organization's reset is not set up. The generic default URL is removed; UI now shows administrator guidance and only renders a reset link when an explicit provider URL is configured | PASS (unconfigured state) |
| 8 | Password reset | Complete workforce SSPR / External ID recovery | Provider handles and confirms recovery | Microsoft SSPR reported that password reset is not properly set up for this organization and directed the user to contact an administrator | BLOCKED (organization setup) |
| 9 | Remember Me | Check whether persistent-login control exists | Do not offer unsupported persistence; use identity-provider behavior | No Remember Me control; MSAL cache configured for `sessionStorage` | PASS |
| 10 | Session expiration | Reject expired API token and return app to sign-in | Expired token rejected and protected UI removed | API unit test rejects expired JWT; the app handles API 401 globally. Live token renewal/expiry needs Entra/API | BLOCKED (live flow) |
| 11 | Logout | Sign out of app and Microsoft session | MSAL redirect logout clears the provider session | Requires a configured Entra registration and tenant session | BLOCKED |
| 12 | Unauthorized user | First-time or disabled account requests access | First-time identity remains Pending; disabled account gets 403; neither receives a role | API provisioning/denial paths are implemented, but SQL is not provisioned to exercise them | BLOCKED (integration) |
| 13 | Student role | Approved Student calls `/api/me` and protected features | Server returns Student role and denies admin endpoints | Requires approved SQL user and configured Entra/API | BLOCKED |
| 14 | Instructor role | Approved Instructor calls role-specific APIs | Server returns Instructor role; admin endpoints remain denied | Requires approved SQL user and configured Entra/API | BLOCKED |
| 15 | Administrator role | Approved Administrator manages users | Server authorizes admin directory and role changes; writes access audit row | Requires SQL schema, managed identity grants, and an approved administrator | BLOCKED |
| 16 | Protected API access | Call API without token, with wrong scope, or wrong role | Reject unauthenticated/unauthorized access independent of browser UI | Unit tests confirm missing bearer, invalid signature, unapproved tenant, wrong audience, expired token, missing scope, and unapproved client are rejected. Live Function/SQL enforcement is not deployed | PASS (validator unit tests); BLOCKED (live API) |
| 17 | API token validation | Validate signed Entra-shaped test JWT and negative cases | Accept only signature/issuer/audience/tenant/lifetime/scope/client matches | Node test suite: 9 tests passed using generated RSA test keys | PASS (unit) |
| 18 | Mobile login | Render login at 390 × 844 viewport | Responsive layout without horizontal overflow | Login form rendered at 315 px wide; document width was 375 px (no horizontal overflow) | PASS |

## Validation commands

- `npm run build` — passed.
- `npm test` — 12 API authentication unit tests passed.
- `npm --prefix api test` — 12 API authentication unit tests passed.
- `node --check` over API source and tests — passed.
- Local browser checks — empty/invalid email, error clearing, absent password field, disabled sign-in while unconfigured, SSPR destination, and mobile overflow.

## Not verified

No actual Entra sign-in, invalid-credential response, SSPR completion, logout, session-expiration round trip, role-specific SQL access, administrator audit write, or deployed API token validation was tested. Those remain blocked until the app registrations, Azure Functions app, database, managed identity permissions, Static Web App, and deployment settings in [README.md](./README.md) are configured.

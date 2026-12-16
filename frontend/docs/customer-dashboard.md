# Customer dashboard

## Route and session

`customer.routes.ts` lazy-loads `CustomerDashboard` at `/customer/dashboard` under the existing Dashboard Layout. The layout supplies the header, responsive sidebar, skip link and logout. The customer root redirects to this page in the prepared route tree.

**Production access is pending.** The root router deliberately excludes the entire dashboard branch. Customer URLs currently show Page not found. The authentication and authorization owners must restore sessions on direct loads, enforce role access and mount the guarded branch before the wildcard. Verify login redirects, session expiry, logout and wrong-role navigation at that point.

The dashboard reads the customer from `SessionService.user()`. Login populates this signal. Session restoration via `AuthService.getCurrentUser()` (`GET /api/auth/me`) belongs upstream. With no customer session the view only shows a sign-in prompt and makes no account request. This display check cannot replace guards or server authorization.

## Components and data flow

| Component | Responsibility |
| --- | --- |
| CustomerDashboard | Owns an Angular RxJS resource keyed by customer ID. Shares one computed summary across sections. A new visit reloads accounts. A changed session or destroyed view cancels the previous read. |
| CustomerProfileSummary | Greets the user by username and displays the role label and shared user icon. A blank username gets a generic greeting. The session contract provides no personal names or email. |
| CustomerAccountOverview | Displays counts, approved balance and up to three AccountCards in service order. Links to the list and individual details. Emits retry to the parent. |
| CustomerQuickActions | Links to the account list. Shows disabled destinations with shared icons and keyboard-accessible explanations. |
| PendingApplicationsInvitations | Shows pending accounts with AccountStatusBadge, type, application date when present and detail links. Accepts independent invitation state. Both previews show up to three items and the full count when loaded. |

### Accounts and balances

`AccountService.getAccounts()` reads `GET /api/accounts` through the existing HTTP interceptors. Spring selects accounts by accepted ownership for the signed-in customer. The dashboard never supplies a customer ID. The existing service maps responses into Account objects and filters invalid records. Details load separately through the accounts feature at `GET /api/accounts/{id}`.

`dashboard-accounts.ts` groups mapped accounts by ID, keeping the last record per ID. Counts cover all unique accounts. Only statuses accepted by `allowsBankingOperations` (currently APPROVED) contribute to the combined balance. Each approved joint account contributes its full balance once. This figure makes no claim about withdrawable funds. The dashboard adds integer cents and uses `formatBalance` for USD. Missing or unsafe approved cents or an unsafe sum produce “Balance unavailable”. No approved accounts gives $0.00.

PENDING accounts represent applications in progress, including joint accounts visible to an accepted owner. Their `appliedAt` is the application date. Invitations are separate from these records.

### States and navigation

Account loading uses LoadingSpinner. Empty results show zero totals, EmptyState and no pending applications. A failed request keeps the profile, navigation and invitations independent. The global interceptor supplies the error banner. The overview offers one retry for all account-dependent sections without repeating the server error. Eligibility remains unknown while loading or after a failure.

Within the prepared route tree, `/customer/accounts` and `/customer/accounts/:id` render the existing list and detail views. All other quick actions remain disabled because their routes resolve to RouteUnavailable.

| Destination under /customer | Integration still needed |
| --- | --- |
| transactions/deposit, transactions/withdraw, transactions/transfer | Enable links only with an eligible approved account and a real destination. Confirm account selection with the transaction owner. |
| applications/individual, applications/joint | Link to each form once implemented. |
| invitations | Connect the invitation service and management view once implemented. |

Use APP_ROUTES for future links. The dashboard performs no writes. The backend already provides `GET /api/accounts/invitations`. There is no frontend invitation service or model yet. Bind the future service's pending results to the component's typed `invitations` input, mapping accountId and applicantUsername. The default unavailable state shows no count. Loading uses LoadingSpinner, an independent failure uses ErrorMessage, and only a loaded empty array shows zero. Coordinate inline error handling with the interceptor and add the management link when available.

## Verification

From the frontend directory with local build watchers stopped, run

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test -- --watch=false
```

The Vitest suite uses Angular TestBed, RouterTestingHarness and HTTP testing fixtures. It mounts the prepared route tree in isolation and checks production routing separately. Once the guards ship, update the inactive-route assertion and verify authorized direct loads, navigation back from details, retry and keyboard access at mobile, tablet and desktop widths using a safe test session.

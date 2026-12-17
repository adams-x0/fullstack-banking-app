# Customer dashboard

## Route and session

`customer.routes.ts` lazy-loads `CustomerDashboard` at `/customer/dashboard` under the existing Dashboard Layout. The layout supplies the header, responsive sidebar, skip link and logout. The customer root redirects to this page in the prepared route tree.

**Production access is pending.** The root router deliberately excludes the entire dashboard branch. Customer URLs currently show Page not found. The authentication and authorization owners must restore sessions on direct loads, enforce role access and mount the guarded branch before the wildcard. Verify login redirects, session expiry, logout and wrong-role navigation at that point.

The dashboard reads the customer from `SessionService.user()`. Login populates this signal. Session restoration via `AuthService.getCurrentUser()` (`GET /api/auth/me`) belongs upstream. With no customer session the view only shows a sign-in prompt and makes no account request. This display check cannot replace guards or server authorization.

## Components and data flow

| Component | Responsibility |
| --- | --- |
| CustomerDashboard | Owns separate account and invitation resources keyed by customer ID. A new visit reloads both lists once. Changing customer or leaving the view cancels outstanding reads. |
| CustomerProfileSummary | Greets the user by username and displays the role label and shared user icon. A blank username gets a generic greeting. The session contract provides no personal names or email. |
| CustomerAccountOverview | Displays counts, approved balance and up to three AccountCards in service order. Links to the list and individual details. Emits retry to the parent. |
| CustomerQuickActions | Links to accounts and invitations, including when the customer has no approved accounts. Deposit, Withdraw and Transfer become links once at least one account is approved (`getCollectionAvailability`, see accounts.md "Account action eligibility"). Otherwise they stay disabled and show the reason. Applications stay disabled. |
| PendingApplicationsInvitations | Shows pending accounts with AccountStatusBadge, type, application date when present and detail links. Accepts independent invitation state. Both previews show up to three items and the full count when loaded. |

### Accounts and balances

`AccountService.getAccounts()` reads `GET /api/accounts` through the existing HTTP interceptors. Spring selects accounts by accepted ownership for the signed-in customer. The dashboard never supplies a customer ID. The existing service maps responses into Account objects and filters invalid records. Details load separately through the accounts feature at `GET /api/accounts/{id}`.

`dashboard-accounts.ts` groups mapped accounts by ID, keeping the last record per ID. Counts cover all unique accounts. Only statuses accepted by `allowsBankingOperations` (currently APPROVED) contribute to the combined balance. Each approved joint account contributes its full balance once. This figure makes no claim about withdrawable funds. The dashboard adds integer cents and uses `formatBalance` for USD. Missing or unsafe approved cents or an unsafe sum produce “Balance unavailable”. No approved accounts gives $0.00.

PENDING accounts represent applications in progress, including joint accounts visible to an accepted owner. Their `appliedAt` is the application date. Invitations are separate from these records.

### States and navigation

Account loading uses LoadingSpinner. Empty results show zero totals, EmptyState and no pending applications. A failed request keeps the profile, navigation and invitations independent. The global interceptor supplies the error banner. The overview offers one retry for all account-dependent sections without repeating the server error. Eligibility remains unknown while loading or after a failure.

Within the prepared route tree, `/customer/accounts` and `/customer/accounts/:id` render the existing list and detail views. Both the invitation preview and quick actions link to `/customer/invitations` using APP_ROUTES. The following destinations still resolve to RouteUnavailable.

| Destination under /customer | Integration still needed |
| --- | --- |
| transactions/deposit, transactions/withdraw, transactions/transfer | Quick actions already link here when an approved account exists. Build the pages and let the customer choose from `getEligibleAccounts`. |
| applications/individual, applications/joint | Disabled. Link to each form once implemented. |

### Joint invitations

The applications feature owns the invitation models, InvitationService, the pendingInvitations resource helper and the lazy JointInvitations view. Each view reads `GET /api/accounts/invitations` once per customer visit. Spring returns pending joint accounts where the signed-in customer's ownership is INVITED. The dashboard shows the count, applicant usernames, account IDs and invitation dates. Unavailable, loading and failed reads show no count. Only a successful empty list displays zero. Invitation retry leaves account data untouched.

Only the management view submits decisions. ConfirmationDialog identifies the applicant and account. InvitationService sends a bodyless POST to `/api/accounts/invitations/{accountId}/accept` or `/api/accounts/invitations/{accountId}/decline`. The session identifies the customer. The existing CSRF interceptor supplies the header and the error interceptor normalizes failures for inline display.

While saving, the view locks all decision buttons. A successful response changes ownership to ACCEPTED or DECLINED and leaves the account PENDING. The view refreshes the list. On a conflict or uncertain outcome, refresh the list before deciding again. No write is automatically retried. Returning to the dashboard reloads both lists so accepted ownership can appear among pending accounts.

## Verification

From the frontend directory with local build watchers stopped, run

```powershell
npm.cmd ci
npm.cmd run build
npm.cmd test -- --watch=false
```

The Vitest suite uses Angular TestBed, RouterTestingHarness and HTTP testing fixtures. It mounts the prepared route tree in isolation and checks production routing separately. Once the guards ship, update the inactive-route assertion and verify authorized direct loads, navigation back from details, retry and keyboard access at mobile, tablet and desktop widths using a safe test session.

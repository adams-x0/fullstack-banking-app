# Customer dashboard

## Route and session

`customer.routes.ts` lazy-loads `CustomerDashboard` at `/customer/dashboard` under Dashboard Layout. The production router mounts this layout with the existing authentication and customer guards. The layout supplies the header, responsive sidebar, skip link and logout. The customer root redirects to the dashboard.

The dashboard reads the customer from `SessionService.user()`. Login populates this signal. Session restoration via `AuthService.getCurrentUser()` (`GET /api/auth/me`) belongs upstream. With no customer session the view only shows a sign-in prompt and makes no account request. This display check cannot replace guards or server authorization.

## Components and data flow

| Component | Responsibility |
| --- | --- |
| CustomerDashboard | Owns separate account and invitation resources keyed by the verified session identity, including a new login with the same user ID. A new visit reloads both lists once. Changing customer or leaving the view cancels outstanding reads. |
| CustomerProfileSummary | Greets the user by username and displays the role label and shared user icon. A blank username gets a generic greeting. The session contract provides no personal names or email. |
| CustomerAccountOverview | Displays counts, approved balance and up to three AccountCards in service order. Links to the list and individual details. Emits retry to the parent. |
| CustomerQuickActions | Links to accounts, application status and invitations even with no approved accounts. Money actions require both eligibility and an implemented transaction view. The two application submission forms are still unavailable. |
| PendingApplicationsInvitations | Shows pending accounts with AccountStatusBadge, type, application date when present and detail links. Accepts independent invitation state. Both previews show up to three items and the full count when loaded. |

### Accounts and balances

`AccountService.getAccounts()` reads `GET /api/accounts` through the existing HTTP interceptors. Spring selects accounts by accepted ownership for the signed-in customer. The dashboard never supplies a customer ID. The existing service maps responses into Account objects and filters invalid records. Details load separately through the accounts feature at `GET /api/accounts/{id}`.

`dashboard-accounts.ts` groups mapped accounts by ID, keeping the last record per ID. Counts cover all unique accounts. Only accounts accepted by the BANK-46 `isApprovedAccount` check contribute to the combined balance. Each approved joint account contributes its full balance once. This figure makes no claim about withdrawable funds. The dashboard adds integer cents and uses `formatBalance` for USD. Missing or unsafe approved cents or an unsafe sum produce “Balance unavailable”. No approved accounts gives $0.00.

PENDING accounts represent applications in progress, including joint accounts visible to an accepted owner. Their `appliedAt` is the application date. Invitations are separate from these records.

### States and navigation

Account loading uses LoadingSpinner. Empty results show zero totals, EmptyState and no pending applications. A failed request keeps the profile, navigation and invitations independent. The global interceptor supplies the error banner. The overview offers one retry for all account-dependent sections without repeating the server error. Eligibility remains unknown while loading or after a failure.

`/customer/accounts` and `/customer/accounts/:id` render the existing list and detail views. Both the invitation preview and quick actions link to `/customer/invitations` using APP_ROUTES. The following destinations still resolve to RouteUnavailable.

| Destination under /customer | Integration still needed |
| --- | --- |
| applications/individual, applications/joint | BANK-50 must supply the two forms. Enable INDIVIDUAL and JOINT independently. |
| transactions/transfer | BANK-56 must supply the workflow. Enable TRANSFER separately. |

### Connecting a completed destination

1. Replace the corresponding placeholder in the feature route array. Check direct navigation and refresh with the customer guards enabled. Customer transaction routes now have their own array (`customerTransactionsRoutes`), so customer-only views stay out of the admin area.
2. Add the matching value to the appropriate list in `CUSTOMER_DESTINATIONS` in `core/constants/customer-destinations.ts`. Deposit and Withdraw are enabled. The application list is empty. The dashboard, sidebar and account views share this configuration. Tests can supply a subset independently.
3. Application links work even if account retrieval fails. Financial links additionally require BANK-46 eligibility. Dashboard links omit `accountId` so the destination must provide account selection. Card links pass the ID as a hint. Recheck it against accessible eligible accounts.
4. After a confirmed deposit or withdrawal, the form displays the returned balance and offers View account and Back to dashboard. The dashboard reloads accounts and invitations once on return. Each mounted view reads current server data once. Avoid a separate pre-navigation read. If a future workflow stays on its own page, refresh its affected data there. Never resubmit a failed operation automatically.
5. Verify the actual successful operation and updated balances or statuses before closing the dependency. Navigation tests with configured destinations only establish the link contract.

### Application status

`/customer/applications` opens the read-only application tracker. The dashboard preview links to `?status=PENDING` when pending accounts exist. Otherwise it links to the full history. Individual preview links still open account details. The preview reuses the dashboard's account data. Opening the tracker or requesting a refresh loads one current list from AccountService.

The tracker shows the current status for each distinct accessible account, including applications for joint accounts the customer joined. It distinguishes applicants from other joint owners. It uses the account ID, application date and review date when available. The API supplies no separate application ID, event log or denial reason. Unaccepted invitations remain separate.

The status query parameter sets the initial filter. Search, type and status changes use the existing account filters locally. Unknown statuses remain visible under All Statuses. A failed request offers retry and never displays an empty result as a substitute.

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

The Vitest suite uses Angular TestBed, RouterTestingHarness and HTTP testing fixtures. It tests the dashboard layout and production routing, including signed-out and wrong-role access. For live verification use a safe customer test session to check deep links, refresh, filters, navigation back from details and session expiry.

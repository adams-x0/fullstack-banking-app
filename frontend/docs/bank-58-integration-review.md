# Arcstone Bank integration review, 22 December 2026

## Scope and disposition

Local main started clean at 7ee74db, matching origin/main after fetch and prune. GitHub listed two open pull requests. Five remote branches contained commits outside main. All integration was staged on integration/bank-57-58. The repository and Jira remain unchanged remotely.

| Jira | Source reviewed | Local disposition and verification |
| --- | --- | --- |
| BANK-54 | bank-54-transaction-service at a82b51b | Original service 8df2589 was already on main. Included the outstanding 2xx parse failure correction via BANK-55. |
| BANK-55 | bank-55-deposit-withdraw at 1b5391f | Original views 2d4436e were already on main. Merged regression coverage with BANK-54. Build passed with 659 tests. |
| BANK-65 | [PR #26](https://github.com/adams-x0/fullstack-banking-app/pull/26) at 6b76c77 | Merged first. Shared request validation and explicit administrator URLs. Build passed with 703 tests. |
| BANK-64 | [PR #27](https://github.com/adams-x0/fullstack-banking-app/pull/27) at bed9dcf | Merged after #26. Account list, details and cancellation. Build passed with 778 tests. |
| BANK-62, BANK-63 | alexnew at 4b0231d | Selectively integrated Alexander Shi's dashboard, profile, overview and staff directory navigation in c04fc1b. Build passed with 779 tests. The branch remains unmerged by ancestry. |
| BANK-56 | Assigned to bachisew in Jira | No pushed customer transfer view or branch located. Took over the missing view in this integration, extending Binyam's AccountTransaction and reusing TransactionService and shared validators. |
| BANK-57, BANK-58 | Local integration and QA | Enabled all destinations, retired the unused placeholder, verified customer and staff workflows, and added regression tests. |

**Recommendation** — BANK-54, BANK-55, BANK-56, BANK-57, BANK-58, BANK-62, BANK-63, BANK-64 and BANK-65 meet the reviewed Jira acceptance criteria locally. No remaining implementation dependency was identified. Coordinate the BANK-56 handoff with bachisew before bringing in any unpublished work. Keep the selective alexnew integration when reconciling future changes. GitHub review, release and Jira transitions remain with the project owner.

## Contract and defect review

- TransactionController accepts POST under both `/api/accounts` and `/api/v1/bank/accounts`. Deposit and withdrawal use `/{id}/deposit` and `/{id}/withdraw` with amount in dollars. Transfer uses `/transfer` with sourceAccountId, destinationAccountId and amount. The response identifies the updated source account. TransactionService checks accepted source ownership for customers, account approval, limits and funds. The receiving account can belong to someone else.
- Alexander's transfer constructed an input then posted null. AdminService now delegates cancellation and transfer to the validated admin clients and converts dollars through parseAmount. These compatibility methods return mapped Account objects. No consumer on integrated main requires the raw DTO. AdminTransactionService delegates account reads to AdminAccountService. Malformed collections produce an error instead of a false empty summary.
- AdminAccountViewingController supplies GET for the admin collection and individual ID. Cancellation uses POST with a null body. A non-cancelled status cannot show a cancellation success heading. Pending or approved accounts must have a zero balance. Staff share customer lookup and application review. The application review and account pages from alexnew would duplicate those workflows and were excluded.
- Customer quick actions and sidebar share destinations. Account list and details pass the selected source ID. The server supplies accepted accounts and each form rechecks eligibility. Counts reload on return. A transfer reloads accessible balances. HTTP errors with a 2xx status, unreadable results, network errors and server errors require balance verification. No automatic financial retries were added.
- BANK-70 remains in the history. Reverification after a denied customer write removed the form and its inline error. A root notice now survives that reset for the same verified customer and clears on identity change. The session, role and CSRF checks remain active.
- Checked the final diff for conflict markers, unused route placeholders, credential patterns and unsupported calls. No backend, schema, shared RDS or dependency manifest changes. The review was scoped to this integration and does not constitute a full security audit.

## Verification

Final production build passed. The full non-watch Angular suite passed 792 tests in 61 files. Maven clean verify passed 483 tests with zero failures, errors or skips. Spring Boot used a fresh PostgreSQL 18 cluster on loopback, schema public from backend/database/schema.sql. Headless Chrome used the built Angular output through a local same-origin proxy to Spring Boot on port 18558. Test passwords were generated per run. Two dedicated registrations were promoted locally for staff scenarios. No live banking data was used.

### Chrome reproduction and actual results

Use a disposable local database and fresh usernames. The final run used alice480ad371, bob480ad371, staff480ad371 and boss480ad371. The following checks passed.

| Exercise | Expected outcome | Observed |
| --- | --- | --- |
| Register, sign in and reload | Four isolated sessions and correct role home pages | Registration 201, login 200, dashboard restored and new customer had no accounts |
| Submit two individual and two joint applications | IDs assigned, pending counts and invitation counts follow the server | First three applications counted as pending. Bob's invitations went from one to zero after acceptance and returned to zero after decline |
| Employee review and tracking | Two approved accounts and a denied application visible | 37 and 39 approved, 38 denied. Declining ownership leaves application 40 pending by design. Administrator later cancelled it |
| Customer navigation | Eight distinct destinations, keyboard activation, direct URLs, refresh and history work | Enter opened every quick action. Back and Forward worked. Dashboard fit 320, 768 and 1440 CSS pixels. Transfer controls had labels and fit 320 pixels |
| Invalid or unauthorized transactions | No money moved | Zero, negative, fractional-cent, same-account and excessive amounts blocked. Denied source stayed unselected. Bob could neither read nor withdraw from Alice's individual account |
| Deposit, withdrawal and transfer | One POST per confirmation despite double clicks | $10.00 deposited, $1.25 withdrawn, $2.50 sent to joint account. List and details showed $6.25 and $2.50. Dashboard total was $8.75 |
| Role boundaries | No access to another role's protected views | Customer and employee denied admin route and account API. Administrator denied customer dashboard. Administrator searched and opened customer details |
| Admin financial operations | Valid operations on accounts without ownership | Deposit $0.50 to 37, transfer $0.50 to 39 and withdraw $0.50 from 39. All returned 200 with no net balance change. Cancellation of 40 returned 200 |
| Delayed failing account read | Loading, error and successful retry | Browser injected a delayed 500 on GET. Spinner, unavailable summary and successful read retry observed |
| Unreadable successful transfer | No success claim and no automatic retry | Browser forwarded a real $0.01 transfer and corrupted only the 200 response body. Review locked until balance refresh showed $6.24. No second write |
| CSRF and external recipient | Rejected write sends no funds. Fresh confirmation required | Missing token and invalid token returned 403. Verified session regained a blank form and a refusal notice. Bob then explicitly sent $0.25 from 39 to 37 and could not read 37 |
| Session changes | Protected content removed and identity rechecked | Logout returned 204 and both tabs went to login. Server session invalidation outside Angular led to login on protected navigation. Restored second tab showed Bob's $2.26 and no Alice identity |

The session test used explicit server invalidation. Elapsed idle timeout was not measured. Browser coverage was desktop Chrome with simulated viewport widths and basic keyboard and label checks. It does not establish WCAG compliance or cross-browser support. The browser harness ran locally with Playwright Core outside the dependency manifest. The repository contains the Angular regression tests and this manual reproduction record.

PostgreSQL reconciliation confirmed eight ledger entries, IDs 46 through 53. Account 37 held $6.49 and joint account 39 held $2.26, totaling $8.75. Denied account 38 and cancelled account 40 held zero. The malformed response produced one transfer and the denied CSRF attempt produced none.

## Files relative to 7ee74db

### Created

- `frontend/docs/bank-58-integration-review.md` (this report)
- `frontend/src/app/features/admin/admin-accounts.routes.ts`
- `frontend/src/app/features/admin/components/admin-account-overview/admin-account-overview.html`
- `frontend/src/app/features/admin/components/admin-account-overview/admin-account-overview.ts`
- `frontend/src/app/features/admin/components/admin-profile-summary/admin-profile-summary.html`
- `frontend/src/app/features/admin/components/admin-profile-summary/admin-profile-summary.ts`
- `frontend/src/app/features/admin/services/admin-account.service.spec.ts`
- `frontend/src/app/features/admin/services/admin-account.service.ts`
- `frontend/src/app/features/admin/services/admin-service.ts`
- `frontend/src/app/features/admin/utils/account-cancellation.utils.spec.ts`
- `frontend/src/app/features/admin/utils/account-cancellation.utils.ts`
- `frontend/src/app/features/admin/views/admin-account-details/admin-account-details.css`
- `frontend/src/app/features/admin/views/admin-account-details/admin-account-details.html`
- `frontend/src/app/features/admin/views/admin-account-details/admin-account-details.spec.ts`
- `frontend/src/app/features/admin/views/admin-account-details/admin-account-details.ts`
- `frontend/src/app/features/admin/views/admin-account-list/admin-account-list.css`
- `frontend/src/app/features/admin/views/admin-account-list/admin-account-list.html`
- `frontend/src/app/features/admin/views/admin-account-list/admin-account-list.spec.ts`
- `frontend/src/app/features/admin/views/admin-account-list/admin-account-list.ts`
- `frontend/src/app/features/admin/views/admin-dashboard/admin-dashboard.html`
- `frontend/src/app/features/admin/views/admin-dashboard/admin-dashboard.ts`
- `frontend/src/app/features/transactions/services/admin-transaction.service.spec.ts`
- `frontend/src/app/features/transactions/services/admin-transaction.service.ts`
- `frontend/src/app/features/transactions/services/transaction-client.ts`
- `frontend/src/app/features/transactions/views/admin-transaction/admin-transaction.css`
- `frontend/src/app/features/transactions/views/admin-transaction/admin-transaction.html`
- `frontend/src/app/features/transactions/views/admin-transaction/admin-transaction.spec.ts`
- `frontend/src/app/features/transactions/views/admin-transaction/admin-transaction.ts`
- `frontend/src/app/features/transactions/views/admin-transactions-home/admin-transactions-home.css`
- `frontend/src/app/features/transactions/views/admin-transactions-home/admin-transactions-home.html`
- `frontend/src/app/features/transactions/views/admin-transactions-home/admin-transactions-home.ts`

### Modified

- `frontend/docs/accounts.md`
- `frontend/docs/customer-dashboard.md`
- `frontend/docs/navigation.md`
- `frontend/docs/routing.md`
- `frontend/docs/transactions.md`
- `frontend/src/app/app.routes.spec.ts`
- `frontend/src/app/core/constants/customer-destinations.ts`
- `frontend/src/app/core/constants/navigation.config.spec.ts`
- `frontend/src/app/core/interceptors/error.interceptor.ts`
- `frontend/src/app/core/services/session.service.spec.ts`
- `frontend/src/app/core/services/session.service.ts`
- `frontend/src/app/features/accounts/accounts.routes.ts`
- `frontend/src/app/features/admin/admin.routes.ts`
- `frontend/src/app/features/customer/components/customer-quick-actions/customer-quick-actions.spec.ts`
- `frontend/src/app/features/customer/customer-banking.integration.spec.ts`
- `frontend/src/app/features/customer/views/customer-dashboard/customer-dashboard.spec.ts`
- `frontend/src/app/features/transactions/services/transaction.service.spec.ts`
- `frontend/src/app/features/transactions/services/transaction.service.ts`
- `frontend/src/app/features/transactions/transactions.routes.ts`
- `frontend/src/app/features/transactions/utils/transaction-validation.utils.spec.ts`
- `frontend/src/app/features/transactions/utils/transaction-validation.utils.ts`
- `frontend/src/app/features/transactions/views/account-transaction/account-transaction.html`
- `frontend/src/app/features/transactions/views/account-transaction/account-transaction.spec.ts`
- `frontend/src/app/features/transactions/views/account-transaction/account-transaction.ts`

### Removed

- `frontend/src/app/features/errors/views/route-unavailable/route-unavailable.css`
- `frontend/src/app/features/errors/views/route-unavailable/route-unavailable.html`
- `frontend/src/app/features/errors/views/route-unavailable/route-unavailable.ts`

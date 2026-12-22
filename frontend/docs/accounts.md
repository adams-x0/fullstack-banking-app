# Bank accounts (data layer)

`features/accounts/` holds the service and models that read the signed-in customer's bank accounts. Views (dashboard, account list, account details) use `AccountService`; they never call the API themselves.

## Files

| File | Purpose |
| --- | --- |
| `services/account.service.ts` | `getAccounts()` and `getAccountById(id)` |
| `models/account-response.model.ts` | `AccountResponse`: the JSON exactly as the backend sends it (`AccountResponseDTO.java`) |
| `models/account.model.ts` | `Account`, the model the app uses, plus `toAccount()`, `toCents()`, `formatBalance()`, `toAccountCardData()` |
| `models/account-type.model.ts` | `AccountType`: `INDIVIDUAL`, `JOINT` |
| `models/account-status.model.ts` | `AccountStatus`: `PENDING`, `APPROVED`, `DENIED`, `CANCELLED`; `toDisplayStatus()`, `allowsBankingOperations()` |
| `models/account-owner.model.ts` | `AccountOwnership`: the user IDs the backend sends (`appliedBy`, `reviewedBy`) |
| `models/account-action.model.ts` | `AccountAction`: `VIEW_DETAILS`, `DEPOSIT`, `WITHDRAW`, `TRANSFER`; `FinancialAction`, `FINANCIAL_ACTIONS` |
| `models/account-action-availability.model.ts` | `AccountActionAvailability` (`allowed`, `reason`) and `AccountActions` (one account's actions plus its restriction message) |
| `utils/account-eligibility.utils.ts` | Which actions an account allows, and why not. See "Account action eligibility" below |

## Backend endpoints

| Method | URL | Result |
| --- | --- | --- |
| GET | `/api/accounts` | Accounts the signed-in customer owns (accepted ownership only) |
| GET | `/api/accounts/{id}` | One of those accounts. **404** if it does not exist *or* is not theirs; the backend does not say which, so the frontend does not either |

Both need a signed-in **customer**; other roles get 403.

## Usage

```ts
private readonly accounts = inject(AccountService);

ngOnInit() {
  this.accounts.getAccounts().subscribe({
    next: (list) => (this.cards = list.map(toAccountCardData)),
    error: (error: ApiError) => { /* the shared banner already shows the message */ },
  });
}
```

```html
@for (card of cards; track card.id) {
  <app-account-card [account]="card" />
} @empty {
  <app-empty-state title="No accounts yet" />
}
```

- Use the eligibility utilities (`getAccountActions`, `canDeposit`, …) before offering deposit, withdraw, or transfer. They allow money actions only for `APPROVED` accounts.
- For details pages, `error.status === 404` means "not found or not yours".

## Data rules

- **IDs** are strings (`"1001"`), matching `AccountCardData.id`. IDs that are not safe whole numbers are rejected.
- **Money** is whole cents (`balanceCents: 12550` = $125.50) to avoid decimal rounding errors. The database's largest balance (`NUMERIC(15,2)`) stays exact.
- **Missing balance** is `null` and shows as "Balance unavailable", never `$0.00`. A real zero shows `$0.00`.
- **Unknown status** values become `UNKNOWN` and never allow banking operations. Lifecycle statuses are separate from ownership/invitation statuses (`INVITED`, `ACCEPTED`).
- **Unknown account types** or invalid records are left out of lists; `getAccountById` fails with code `INVALID_RESPONSE`.
- **Errors** (401, 403, 404, 500, network = status 0) are turned into `ApiError` by the shared `errorInterceptor`, which also shows the banner. The service does not catch them.
- **Privacy:** nothing is stored in `localStorage`/`sessionStorage`. A response that arrives after the user changed (logout or a different login) is dropped.
- **No owner names:** the backend sends no owner list today. Add fields to `AccountOwnership` only when it does.



## Customer account list page

`/customer/accounts` shows the signed-in customer's accounts (`views/account-list/`). `/admin/accounts` is a separate admin page; see "Administrator accounts and cancellation" below.

- **States:** loading → list, empty state ("No Bank Accounts" with a Track applications action), or error with **Try again**. An error is never shown as an empty list.
- **Refresh** keeps the old cards visible but faded (`aria-busy`) and ignores extra clicks while a request is running. A failed refresh clears the old accounts so stale balances are not shown.
- **Cards** reuse the shared `AccountCard` and status badge. Joint accounts show a "Shared balance" note.
- **Actions:** View Details for every account. Implemented Deposit, Withdraw and Transfer links only for `APPROVED` accounts, linked as `?accountId=<id>` for the transaction pages to read. Other accounts show why (see "Account action eligibility"). Each account is checked on its own.
- **Search and filters:** see "Account search and filters" below.
- Customer routes run under the authentication and customer guards. The tracker is read-only. New application links require a working form in the [destination configuration](customer-dashboard.md#connecting-a-completed-destination).
- AccountService maps each accessible ID once, keeping the last row. A details response must match the requested ID. The service discards late data when the session identity changes, including a new login by the same customer.
- The sidebar uses eligible action names from the current session's latest account read. It makes no extra account requests. Loading, failure or a session change removes those shortcuts. A details read evaluates only the selected account. Account-specific financial links disappear while refreshing.
- BANK-55 enables Deposit and Withdraw for approved accounts. Transfer stays hidden until BANK-56 supplies the view. An unreadable account collection shows a load error. Only a successful empty array represents no accounts.


## Account details page

`/customer/accounts/:id` shows one account (`views/account-details/`). It reads the ID from the URL and loads it with `AccountService.getAccountById()`. `/admin/accounts/:id` is a separate admin page; see "Administrator accounts and cancellation" below.

- **Shows:** the shared `AccountCard` (type, ID, balance, status badge), applied and reviewed dates, ownership information, and available actions. Joint accounts show a "Shared account balance" note.
- **Not shown:** the reviewing employee's ID, and any user IDs.
- **Actions:** Implemented Deposit, Withdraw and Transfer links only for `APPROVED` accounts (`getAccountActions`), linked as `?accountId=<id>`. Other statuses show the reason instead. Back to My Accounts is always shown.
- **States:**

  | Result | Screen |
  |---|---|
  | loading | spinner (old details stay dimmed while refreshing) |
  | 400, e.g. `/customer/accounts/abc` | "Invalid Account Link"; no request is sent |
  | 404 | "Account Unavailable"; never says whether the account exists |
  | other errors (0, 500, …) | error message with **Try again** |

- **Changing account:** when the `:id` changes, the old request is cancelled and the old details are cleared, so a slow answer for the previous account can never appear.
- **Refresh** ignores extra clicks while a request is running.

## Account ownership component

`<app-account-ownership [account]="account" [currentUserId]="userId" />` (`components/account-ownership/`), class `AccountOwnershipInfo`. Read-only: it never calls the API.

`GET /api/accounts/{id}` sends no owner list, names, or invitation statuses, so the component shows only what is certain:

| Shown | Source |
|---|---|
| Ownership type: Individual / Joint | `account.type` |
| Your ownership status: **Accepted** | the backend returns an account only to owners whose ownership is `ACCEPTED` |
| "You applied" / "You joined by accepting an invitation" | `appliedBy` compared with the signed-in user; hidden when the user is unknown |
| Other owners: not shown | the backend doesn't send them |

Ownership status (who owns the account) is separate from the account's lifecycle status (Pending, Approved, …). Add owner details only when the backend starts sending them.


## Account search and filters

The account list has a search box and two filters (`components/account-filters/`). Filtering runs in the browser on the accounts already loaded by `getAccounts()`: changing a filter never calls the API.

| Criterion | Values | Rule |
|---|---|---|
| Search | full or partial account ID | spaces before/after are ignored; blank = no search; compared as text, so long IDs never lose digits |
| Account type | All, Individual, Joint | |
| Account status | All, Pending, Approved, Denied, Cancelled | an `UNKNOWN` status appears only under All, never under Approved |

- All criteria apply together (AND). "Showing X of Y accounts" is announced to screen readers when it changes.
- Each active criterion has its own clear (×) button; **Reset Filters** restores `DEFAULT_ACCOUNT_FILTER`.
- **No Bank Accounts** = the customer has none (filters hidden). **No Matching Accounts** = filters hide every account (with Reset Filters). A loading failure shows the error, never either empty state.
- Filters are kept across Refresh and Try again, live only in memory (no browser storage), and are gone when the page closes, e.g. on logout.
- The customer dashboard loads its own accounts, so filtering never changes dashboard totals.

Usage:

    <app-account-filters [(filter)]="criteria" [total]="accounts().length" [matching]="items().length" />

The logic is plain functions in `utils/account-filter.utils.ts` (`filterAccounts`, `matchesSearch`, `matchesAccountType`, `matchesAccountStatus`, `hasActiveFilters`), with no Angular, so it can be reused on other pages.


## Account action eligibility

`utils/account-eligibility.utils.ts` is the one place that decides which account actions the frontend offers. The account list, account details and the dashboard quick actions all use it, so they always agree. It follows the Spring Boot rules (`TransactionService`): money operations need an `APPROVED` account with `ACCEPTED` ownership, and `GET /api/accounts` returns only accounts with accepted ownership.

| Account | View details | Deposit / Withdraw / Transfer | Message |
|---|---|---|---|
| Approved | yes | yes | none |
| Pending | yes | no | Financial operations are unavailable until this account is approved. |
| Denied | yes | no | Financial operations are unavailable because this account application was denied. |
| Cancelled | yes | no | Financial operations are unavailable because this account has been cancelled. |
| Unknown status | yes | no | Account eligibility could not be verified. |
| Missing or invalid (bad ID, unknown type) | no | no | Account information is currently unavailable. |

For a collection, such as the dashboard quick actions (`getCollectionAvailability`):

| Accounts | Money actions | Message |
|---|---|---|
| still loading | disabled | Please wait while account eligibility is verified. |
| failed to load | disabled | Account information is currently unavailable. |
| none approved | disabled | You need an approved bank account to perform this operation. |
| at least one approved | eligible for links to implemented transaction pages | the dashboard keeps unfinished destinations disabled |

- **Functions:** `getActionAvailability(account, action)` returns `{ allowed, reason? }`. `getAccountActions(account)` returns every action for one account plus its `restriction` message. There are also `isApprovedAccount`, `canViewAccountDetails`, `canDeposit`, `canWithdraw`, `canTransfer`, `getEligibleAccounts` (a new array, e.g. the account choices on a transaction page) and `hasEligibleAccount`.
- **Balance is not checked:** an approved account with $0.00 or "Balance unavailable" still allows actions. The transaction pages and the backend check amounts and funds.
- **Pure functions:** no API calls, no changes to the accounts, nothing stored in the browser.
- **Not security:** hiding a button only guides the customer. The backend still rejects any operation on an account that isn't approved or isn't theirs.
- Disabled quick actions use `aria-disabled` and `aria-describedby`, so screen readers read the reason. The message is announced when it changes (`aria-live`).

## Administrator accounts and cancellation

`features/admin/` holds the admin's view of every bank account (BANK-64). It never uses `AccountService`; customer pages never use `AdminAccountService`.

| File | Purpose |
| --- | --- |
| `admin-accounts.routes.ts` | `adminAccountsRoutes`: `/admin/accounts` and `/admin/accounts/:id`, lazy-loaded under the admin area (signed in + `adminGuard`) |
| `services/admin-account.service.ts` | `getAccounts()`, `getAccount(id)`, `cancelAccount(id)` |
| `utils/account-cancellation.utils.ts` | `getCancellationAvailability(account)` returns `{ allowed, reason? }`; `canCancelAccount(account)` |
| `views/admin-account-list/` | Every account with status badge, balance, applicant, an "Eligible for cancellation" note, search and filters (in the browser) |
| `views/admin-account-details/` | One account with review details (applicant, reviewer, dates) and the cancellation flow |

### Backend endpoints (ADMIN only)

| Method | URL | Result |
| --- | --- | --- |
| GET | `/api/v1/bank/accounts` | Every account, whoever owns it |
| GET | `/api/v1/bank/accounts/{id}` | One account. **400** for a bad ID, **404** if it does not exist |
| POST | `/api/v1/bank/accounts/{id}/cancel` | No body. Sets `CANCELLED` and returns the account; keeps `reviewedBy`/`reviewedAt`. **400** unless the account is `PENDING` or `APPROVED` with a zero balance; **404** if it does not exist |

### Cancellation rules

- **Offered only** for `PENDING` or `APPROVED` accounts whose balance is exactly $0.00. Otherwise the details page says why (already cancelled, denied, balance not zero with the amount, or balance unavailable). An unknown balance is never treated as zero.
- **Backend decides.** The check only decides what is offered; the server checks again and its answer counts.
- **Confirm first.** "Cancel account" opens a danger confirmation. Declining sends nothing. Confirming sends one POST; the button is disabled and further confirms are ignored while it runs. Nothing is retried.
- **Actual result.** The page shows the status the server returned ("Account 1001 is now Cancelled."), uses the returned record (review details kept), then reloads it.
- **Errors:**
  - **400/404:** the account changed or no longer exists. The page says nothing was cancelled and reloads the account.
  - **403 and others:** the server's message.
  - **Network error, 5xx or unreadable answer** (`isOutcomeUnknown`): the page says it couldn't confirm the result and keeps cancellation off until the admin refreshes.
- **Sessions:** answers that arrive after the signed-in user changed are ignored, and the page starts over for the new session.
- **No generic edits:** the admin pages only view and cancel accounts.

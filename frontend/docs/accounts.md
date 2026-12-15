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

- Use `allowsBankingOperations(account.status)` before offering deposit, withdraw, or transfer. It is true only for `APPROVED`.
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

`/customer/accounts` shows the signed-in customer's accounts (`views/account-list/`). `/admin/accounts` still uses `accountsRoutes` and is not affected.

- **States:** loading → list, empty state ("No Bank Accounts" with an Apply action), or error with **Try again**. An error is never shown as an empty list.
- **Refresh** keeps the old cards visible but faded (`aria-busy`) and ignores extra clicks while a request is running. A failed refresh clears the old accounts so stale balances are not shown.
- **Cards** reuse the shared `AccountCard` and status badge. Joint accounts show a "Shared balance" note.
- **Actions:** View Details for every account. Deposit, Withdraw and Transfer only for `APPROVED` accounts, linked as `?accountId=<id>` for the transaction pages to read.
- **Filtering:** `filter` is a public signal (`(account) => boolean`) ready for a future search or filter bar.
- **Not visible in the browser yet:** dashboard routes are mounted only once route guards exist.
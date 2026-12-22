# Transactions (service and validation)

`features/transactions/` holds the service, request models and checks for deposits, withdrawals and transfers. BANK-55 and BANK-56 share one customer transaction form. The checks are role-neutral so the admin workflows can reuse them.

## Files

| File | Purpose |
| --- | --- |
| `models/transaction.model.ts` | `AmountRequest`, `TransferRequest` (the JSON bodies), `AmountInput`, `TransferInput` (what pages pass in), `Validation<T>` |
| `utils/transaction-validation.utils.ts` | `parseAmount`, `validateAmountCents`, `toApiAmount`, `validateAccountId`, `buildAmountRequest`, `buildTransferRequest`, `isOutcomeUnknown`, `MAX_AMOUNT_CENTS`, `TRANSACTION_MESSAGES` |
| `services/transaction-client.ts` | `TransactionClient`: the shared request logic (checks first, sends once, never retries, verifies the answer). Each subclass names its endpoint. |
| `services/transaction.service.ts` | `TransactionService`: `deposit()`, `withdraw()`, `transfer()` for the signed-in customer (`/api/accounts`) |
| `services/admin-transaction.service.ts` | `AdminTransactionService`: `getAccounts()`, `deposit()`, `withdraw()`, `transfer()` for administrators (`/api/v1/bank/accounts`) |
| `views/account-transaction/` | `AccountTransaction`: the customer deposit, withdrawal and transfer page |
| `views/admin-transaction/` | `AdminTransaction`: the admin deposit, withdrawal and transfer page |
| `views/admin-transactions-home/` | `AdminTransactionsHome`: `/admin/transactions`, links to the three admin operations |
| `transactions.routes.ts` | `customerTransactionsRoutes` (customer) and `adminTransactionsRoutes` (admin) |

## Backend endpoints

Checked against `TransactionController`, `BankAccountTransactionDTO` and `TransactionService` (Spring Boot).

| Method | URL | Body | Returns |
| --- | --- | --- | --- |
| POST | `/api/accounts/{id}/deposit` | `{ "amount": 125.5 }` | the updated account |
| POST | `/api/accounts/{id}/withdraw` | `{ "amount": 125.5 }` | the updated account |
| POST | `/api/accounts/transfer` | `{ "sourceAccountId": 1001, "destinationAccountId": 2002, "amount": 125.5 }` | the **source** account |

- The response is `AccountResponseDTO`, the same as `GET /api/accounts/{id}`, so it becomes an `Account` through `toAccount()`.
- The user is never sent: the server reads it from the session. The CSRF token is added by `csrfInterceptor`.
- Admins use `/api/v1/bank/accounts/...` (same bodies and responses) through `AdminTransactionService`. `TransactionService` never calls those URLs, and customer pages never inject the admin service.

## Usage

```ts
private readonly transactions = inject(TransactionService);

submit(text: string, accountId: string) {
  const amount = parseAmount(text);
  if (!amount.valid) {
    this.amountError.set(amount.message);
    return;
  }
  this.transactions.deposit({ accountId, amountCents: amount.value }).subscribe({
    next: (account) => { /* show the new balance, e.g. formatBalance(account.balanceCents) */ },
    error: (error: ApiError) => {
      if (isOutcomeUnknown(error)) {
        // Say: "We could not confirm this. Check your account before trying again."
      }
      // Otherwise it was refused and nothing changed. The banner already shows why.
    },
  });
}
```

`transfer({ sourceAccountId, destinationAccountId, amountCents })` works the same way.

## Rules

- **Amounts are whole cents** inside the app (`12550` = $125.50), like `Account.balanceCents`. `toApiAmount` turns them into dollars only for the request body; this is exact for every allowed amount.
- **Checked before sending** (same rules as the backend): amount greater than zero, at most $9,999,999,999,999.99, no fraction of a cent (trailing zeros like `10.500` are fine), valid account IDs, and two different accounts for a transfer. A failed check returns an `ApiError` with status 400 and nothing is sent.
- **`parseAmount`** reads what the user typed: `25`, `25.5`, `.75`, `$1,250.00`. It never goes through floating point, so `0.1 + 0.2` style errors cannot happen.
- **The backend decides** ownership, account status, funds and balance limits. The frontend checks only guide the user.
- **Never retried.** Each call sends one request when subscribed; nothing retries it (not the service, not the interceptors). A repeated request could move money twice. Subscribe once per click and disable the button while it runs.
- **Errors:** `errorInterceptor` turns every failure into an `ApiError` and shows the banner with our own text (the server's message is never shown).

  | Failure | Status | `isOutcomeUnknown` | Meaning |
  | --- | --- | --- | --- |
  | refused, e.g. insufficient funds, account not approved | 400 | false | nothing changed |
  | CSRF token refused / not allowed | 403 | false | nothing changed |
  | account missing or not theirs | 404 | false | nothing changed |
  | server error | 5xx | **true** | it may or may not have happened |
  | no connection | 0 | **true** | it may or may not have happened |
  | success that could not be read | `INVALID_RESPONSE` | **true** | it was probably done |
  | 200 with a body Angular could not parse | 2xx | **true** | it was probably done |

  When the outcome is unknown, tell the user to check the account before submitting again.
- **No transaction history:** the backend records transactions but has no endpoint to read them yet, so the frontend does not pretend to.

## Known limits

- Every backend refusal arrives with the same code, `BAD_REQUEST`, so the page cannot tell "insufficient funds" from "account not approved". Distinct codes (e.g. `INSUFFICIENT_FUNDS`) would need a backend change agreed with the team.

## Customer transactions

`/customer/transactions/deposit` and `/customer/transactions/withdraw` share `AccountTransaction` with `/customer/transactions/transfer`. The route's `data: { operation }` picks the words and the service call. All three routes sit behind the customer guards. Deposit, Withdraw and Transfer are switched on in `CUSTOMER_DESTINATIONS`, so the dashboard, sidebar, account list and account details link to them.

1. **Accounts:** loads `GET /api/accounts` and offers only accounts that allow the action (`getEligibleAccounts`: `APPROVED` with accepted ownership). `?accountId=1001` (from the account pages) preselects that account if it is eligible; otherwise the page says it can't be used, without saying whether it exists. A single eligible account is selected automatically only when the link omits the ID. Changing the ID on an open form resets the draft and checks the new ID against eligible accounts. No eligible account: "No eligible accounts" with a link to My Accounts.
2. **Form:** shows the selected account's current balance. The amount uses `parseAmount`. When the balance is known, a withdrawal or transfer above it ("Insufficient funds…") and a deposit past the maximum balance are blocked. An unknown balance is left to the backend. Errors appear after the first submit, linked with `aria-describedby` / `aria-invalid`.
3. **Confirmation:** "Review deposit" opens `ConfirmationDialog` ("Deposit $25.00 to account 1001? Current balance: …"). Cancel sends nothing and keeps the amount.
4. **Sending:** one call with `{ handleErrorInline: true }`, so the page shows the error instead of the shared banner. The form is disabled ("Processing…") until the answer arrives; a second click does nothing.

| Answer | Page shows |
| --- | --- |
| success | "$25.00 deposited to account 1001. New balance: $7,525.00." The balance on the page is replaced with the server's answer, the amount is cleared, and the customer can open account details or return to a freshly loaded dashboard. |
| 400 | "The bank did not accept this deposit… Nothing was deposited." |
| 404 | "This account isn't available… Nothing was deposited." |
| other refusals (e.g. 403) | the safe message from `errorInterceptor` |
| no connection, 5xx, unreadable success | "We couldn't confirm whether your deposit went through…" and a **Refresh balances** button. Review remains disabled until a successful balance refresh clears the amount. Refresh only reads accounts. No write is replayed. |

A successful response must identify the expected approved account and include a usable balance. A session change clears the previous customer's form and disconnects outstanding requests. Leaving the page cannot reverse a transaction already received by the server. Check the account before submitting again if the outcome is uncertain.

For transfers, enter the receiving account ID. The confirmation shows both IDs and the amount. Spring checks the receiving account without disclosing another customer's balance. A successful transfer reloads the customer's accessible accounts so an owned destination also updates. An unreadable 2xx response requires a balance check.

## Administrator transactions

`/admin/transactions` lists the three operations. `/admin/transactions/deposit`, `/withdraw` and `/transfer` open `AdminTransaction`; the route's `data: { operation }` picks the words and the call. The admin area's guards (signed in, role `ADMIN`) protect every route, so customers and employees reach Access Denied before any admin request is sent. Spring Security also limits `/api/v1/bank/**` to `ADMIN`.

| | Customer page | Admin page |
| --- | --- | --- |
| Service and endpoints | `TransactionService`, `/api/accounts/...` | `AdminTransactionService`, `/api/v1/bank/accounts/...` |
| Accounts offered | the customer's own approved accounts (`GET /api/accounts`) | every approved account, whoever owns it (`GET /api/v1/bank/accounts`) |
| Operations | deposit, withdraw, transfer | deposit, withdraw, transfer |

Both pages share the checks (`parseAmount`, `isOutcomeUnknown`), the confirmation dialog, the inline errors and the "send once" rules.

1. **Accounts:** offers `APPROVED` accounts only (`getEligibleAccounts`); pending, denied and cancelled accounts are not listed. `?accountId=1001` preselects the (source) account if it is eligible; otherwise the page says why.
2. **Checks:** a valid amount; for a withdrawal or transfer, no more than the known source balance; for a deposit, the account's maximum balance; for a transfer, two different accounts and the receiving account's maximum balance. Unknown balances are left to the backend.
3. **Confirmation summary:** e.g. "Transfer $1,000.00 from account 1001 (balance $7,500.00) to account 2002 (balance $25.00)?". Cancel sends nothing.
4. **Sending:** one call, errors shown on the page (`handleErrorInline`). The form is locked while it runs, and a second click does nothing. If someone else signs in meanwhile, nothing is sent and late answers are ignored.

| Answer | Page shows |
| --- | --- |
| success | the amount and the new balance from the server's answer, then every account is reloaded (a transfer also changes the receiving account) |
| 400 | "The bank did not accept this transfer… Nothing was transferred." |
| 404 | "An account in this transfer no longer exists… Nothing was transferred." |
| other refusals (e.g. 403) | the safe message from `errorInterceptor` |
| no connection, 5xx, unreadable success | "We couldn't confirm whether the transfer went through…". The form stays locked until **Refresh balances** reloads the accounts. Nothing is resent. |

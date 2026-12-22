# Transactions (service and validation)

`features/transactions/` holds the service, request models and checks for deposits, withdrawals and transfers. The deposit and withdrawal page (BANK-55) uses them; the transfer page (BANK-56) comes later. The checks are role-neutral so the admin workflows can reuse them.

## Files

| File | Purpose |
| --- | --- |
| `models/transaction.model.ts` | `AmountRequest`, `TransferRequest` (the JSON bodies), `AmountInput`, `TransferInput` (what pages pass in), `Validation<T>` |
| `utils/transaction-validation.utils.ts` | `parseAmount`, `validateAmountCents`, `toApiAmount`, `validateAccountId`, `buildAmountRequest`, `buildTransferRequest`, `isOutcomeUnknown`, `MAX_AMOUNT_CENTS`, `TRANSACTION_MESSAGES` |
| `services/transaction.service.ts` | `TransactionService`: `deposit()`, `withdraw()`, `transfer()` for the signed-in customer |
| `views/account-transaction/` | `AccountTransaction`: the deposit and withdrawal page |
| `transactions.routes.ts` | `customerTransactionsRoutes` (customer) and `transactionsRoutes` (admin placeholders) |

## Backend endpoints

Checked against `TransactionController`, `BankAccountTransactionDTO` and `TransactionService` (Spring Boot).

| Method | URL | Body | Returns |
| --- | --- | --- | --- |
| POST | `/api/accounts/{id}/deposit` | `{ "amount": 125.5 }` | the updated account |
| POST | `/api/accounts/{id}/withdraw` | `{ "amount": 125.5 }` | the updated account |
| POST | `/api/accounts/transfer` | `{ "sourceAccountId": 1001, "destinationAccountId": 2002, "amount": 125.5 }` | the **source** account |

- The response is `AccountResponseDTO`, the same as `GET /api/accounts/{id}`, so it becomes an `Account` through `toAccount()`.
- The user is never sent: the server reads it from the session. The CSRF token is added by `csrfInterceptor`.
- Admins use `/api/v1/bank/accounts/...` instead. `TransactionService` never calls those URLs; an admin service can reuse the models and checks.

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

## Deposit and withdrawal page

`/customer/transactions/deposit` and `/customer/transactions/withdraw` open the same component, `AccountTransaction`; the route's `data: { operation }` picks the words and the service call. Both routes sit behind the customer guards. Deposit and Withdraw are switched on in `CUSTOMER_DESTINATIONS`, so the dashboard, sidebar, account list and account details link to them.

1. **Accounts:** loads `GET /api/accounts` and offers only accounts that allow the action (`getEligibleAccounts`: `APPROVED` with accepted ownership). `?accountId=1001` (from the account pages) preselects that account if it is eligible; otherwise the page says it can't be used, without saying whether it exists. A single eligible account is selected automatically only when the link omits the ID. Changing the ID on an open form resets the draft and checks the new ID against eligible accounts. No eligible account: "No eligible accounts" with a link to My Accounts.
2. **Form:** shows the selected account's current balance. The amount uses `parseAmount`. When the balance is known, a withdrawal above it ("Insufficient funds…") and a deposit past the maximum balance are blocked. An unknown balance is left to the backend. Errors appear after the first submit, linked with `aria-describedby` / `aria-invalid`.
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

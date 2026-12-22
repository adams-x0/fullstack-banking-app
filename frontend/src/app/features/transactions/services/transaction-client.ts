import { HttpClient, HttpContext } from '@angular/common/http';
import { inject } from '@angular/core';
import { map, Observable, throwError } from 'rxjs';
import { HANDLE_ERROR_INLINE } from '../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../core/models/api-error.model';
import { isApprovedAccount } from '../../accounts/utils/account-eligibility.utils';
import { toAccount, type Account } from '../../accounts/models/account.model';
import type { AccountResponse } from '../../accounts/models/account-response.model';
import type {
  AmountInput,
  AmountRequest,
  TransferInput,
  TransactionOptions,
  TransferRequest,
} from '../models/transaction.model';
import {
  MAX_AMOUNT_CENTS,
  buildAmountRequest,
  buildTransferRequest,
  TRANSACTION_MESSAGES,
  validateAccountId,
} from '../utils/transaction-validation.utils';

/**
 * The request logic shared by the customer and admin transaction services.
 *
 * Spring Boot's TransactionController answers on two paths with the same body and response:
 * `/api/accounts/...` for customers and `/api/v1/bank/accounts/...` for admins. Each
 * subclass names its own path in `accountsUrl`, so which endpoint a page uses is always
 * visible in the service it injects. The backend decides who may use which path.
 *
 * - **Checks first:** an invalid account ID, amount or same-account transfer fails with an
 *   ApiError (status 400) and nothing is sent.
 * - **Sends once:** each call sends exactly one request when subscribed, and nothing is ever
 *   retried. A repeated request could move money twice. Subscribe once per user action.
 * - **CSRF and errors** come from the shared interceptors: csrfInterceptor adds the token,
 *   errorInterceptor turns failures into an ApiError and shows the banner (or not, with
 *   `{ handleErrorInline: true }` when the page shows the error itself). Use
 *   isOutcomeUnknown(error) to tell "refused" (nothing changed) from "unknown" (check first).
 * - **Returns** the updated account as an Account (for a transfer, the source account).
 */
export abstract class TransactionClient {
  protected readonly http = inject(HttpClient);

  /** e.g. '/api/accounts'. The operation paths are added to it. */
  protected abstract readonly accountsUrl: string;

  /** POST {accountsUrl}/{id}/deposit with { amount }. */
  deposit(input: AmountInput, options?: TransactionOptions): Observable<Account> {
    return this.sendAmount('deposit', input, options);
  }

  /** POST {accountsUrl}/{id}/withdraw with { amount }. */
  withdraw(input: AmountInput, options?: TransactionOptions): Observable<Account> {
    return this.sendAmount('withdraw', input, options);
  }

  /** POST {accountsUrl}/transfer with { sourceAccountId, destinationAccountId, amount }. */
  transfer(input: TransferInput, options?: TransactionOptions): Observable<Account> {
    const body = buildTransferRequest(input);
    if (!body.valid) return rejected(body.message);
    return this.http
      .post<AccountResponse>(`${this.accountsUrl}/transfer`, body.value satisfies TransferRequest, {
        context: errorContext(options),
      })
      .pipe(map((response) => readAccount(response, String(body.value.sourceAccountId))));
  }

  private sendAmount(
    operation: 'deposit' | 'withdraw',
    input: AmountInput,
    options?: TransactionOptions,
  ): Observable<Account> {
    const accountId = validateAccountId(input.accountId);
    if (!accountId.valid) return rejected(accountId.message);
    const body = buildAmountRequest(input.amountCents);
    if (!body.valid) return rejected(body.message);
    return this.http
      .post<AccountResponse>(
        `${this.accountsUrl}/${accountId.value}/${operation}`,
        body.value satisfies AmountRequest,
        { context: errorContext(options) },
      )
      .pipe(map((response) => readAccount(response, String(accountId.value))));
  }
}

export function errorContext(options?: TransactionOptions): HttpContext {
  return new HttpContext().set(HANDLE_ERROR_INLINE, options?.handleErrorInline ?? false);
}

function rejected(message: string): Observable<never> {
  return throwError(() => new ApiError(400, 'BAD_REQUEST', message));
}

// The request succeeded, so the money may have moved even if the answer can't be read.
function readAccount(response: AccountResponse, expectedId: string): Account {
  const account = toAccount(response);
  if (
    account === null ||
    account.id !== expectedId ||
    !isApprovedAccount(account) ||
    account.balanceCents === null ||
    !Number.isSafeInteger(account.balanceCents) ||
    account.balanceCents < 0 ||
    account.balanceCents > MAX_AMOUNT_CENTS
  ) {
    throw new ApiError(502, 'INVALID_RESPONSE', TRANSACTION_MESSAGES.invalidResponse);
  }
  return account;
}

import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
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

/** The customer endpoints. Admins have their own under /api/v1/bank, which this service never uses. */
const ACCOUNTS_URL = '/api/accounts';

/**
 * Sends the signed-in customer's deposits, withdrawals and transfers to Spring Boot.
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
 *   The backend decides ownership, status, funds and limits.
 */
@Injectable({ providedIn: 'root' })
export class TransactionService {
  private readonly http = inject(HttpClient);

  /** POST /api/accounts/{id}/deposit with { amount }. */
  deposit(input: AmountInput, options?: TransactionOptions): Observable<Account> {
    return this.sendAmount('deposit', input, options);
  }

  /** POST /api/accounts/{id}/withdraw with { amount }. */
  withdraw(input: AmountInput, options?: TransactionOptions): Observable<Account> {
    return this.sendAmount('withdraw', input, options);
  }

  /** POST /api/accounts/transfer with { sourceAccountId, destinationAccountId, amount }. */
  transfer(input: TransferInput, options?: TransactionOptions): Observable<Account> {
    const body = buildTransferRequest(input);
    if (!body.valid) return rejected(body.message);
    return this.http
      .post<AccountResponse>(`${ACCOUNTS_URL}/transfer`, body.value satisfies TransferRequest, {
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
        `${ACCOUNTS_URL}/${accountId.value}/${operation}`,
        body.value satisfies AmountRequest,
        { context: errorContext(options) },
      )
      .pipe(map((response) => readAccount(response, String(accountId.value))));
  }
}

function errorContext(options?: TransactionOptions): HttpContext {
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

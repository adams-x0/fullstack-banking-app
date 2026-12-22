import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, type Observable, throwError } from 'rxjs';
import { HANDLE_ERROR_INLINE } from '../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../core/models/api-error.model';
import { toAccount, uniqueAccounts, type Account } from '../../accounts/models/account.model';
import type { AccountResponse } from '../../accounts/models/account-response.model';

/** The administrator account endpoints. Spring Security allows /api/v1/bank/** to ADMIN only. */
export const ADMIN_ACCOUNTS_URL = '/api/v1/bank/accounts';

/** Optional settings for an AdminAccountService call. */
export interface AdminAccountOptions {
  /** true when the page shows the error itself: the shared banner stays hidden. */
  handleErrorInline?: boolean;
}

export const ADMIN_ACCOUNT_MESSAGES = {
  invalidId: 'A valid account ID is required.',
  invalidResponse: 'The account information could not be read.',
  cancelUnreadable:
    'The cancellation was sent, but the response could not be read. Refresh to check the account before trying again.',
} as const;

/**
 * An administrator's view of every bank account, and account cancellation.
 *
 * - GET  /api/v1/bank/accounts            every account (AdminAccountViewingController)
 * - GET  /api/v1/bank/accounts/{id}       one account; 404 if it doesn't exist
 * - POST /api/v1/bank/accounts/{id}/cancel  no body; the server reads the admin from the
 *   session and returns the account as it is afterwards (AccountController)
 *
 * Unlike AccountService, nothing here depends on owning the account. The backend decides
 * whether a cancellation is allowed (PENDING or APPROVED, zero balance) and keeps the
 * original review details. Nothing is ever retried: a write reaches the server at most once
 * per subscription. Customer pages must never inject this service.
 */
@Injectable({ providedIn: 'root' })
export class AdminAccountService {
  private readonly http = inject(HttpClient);

  /** Every account, as clean Account models. Unreadable records are left out. */
  getAccounts(options?: AdminAccountOptions): Observable<Account[]> {
    return this.http.get<AccountResponse[]>(ADMIN_ACCOUNTS_URL, { context: context(options) }).pipe(
      map((responses) => {
        const accounts = Array.isArray(responses)
          ? responses.map(toAccount).filter((account): account is Account => account !== null)
          : [];
        if (!Array.isArray(responses) || (responses.length && !accounts.length)) {
          throw new ApiError(502, 'INVALID_RESPONSE', ADMIN_ACCOUNT_MESSAGES.invalidResponse);
        }
        return uniqueAccounts(accounts);
      }),
    );
  }

  /** One account. An invalid ID fails with status 400 without sending anything. */
  getAccount(id: string, options?: AdminAccountOptions): Observable<Account> {
    if (!isAccountId(id)) return invalidId();
    return this.http
      .get<AccountResponse>(`${ADMIN_ACCOUNTS_URL}/${id}`, { context: context(options) })
      .pipe(map((response) => readAccount(response, id, ADMIN_ACCOUNT_MESSAGES.invalidResponse)));
  }

  /**
   * Cancels one account. Returns the account as the server saved it, so the page can show
   * the actual resulting status. An answer that can't be read fails with INVALID_RESPONSE:
   * the account may already be cancelled, so the page must refresh before trying again.
   */
  cancelAccount(id: string, options?: AdminAccountOptions): Observable<Account> {
    if (!isAccountId(id)) return invalidId();
    return this.http
      .post<AccountResponse>(`${ADMIN_ACCOUNTS_URL}/${id}/cancel`, null, {
        context: context(options),
      })
      .pipe(map((response) => readAccount(response, id, ADMIN_ACCOUNT_MESSAGES.cancelUnreadable)));
  }
}

function isAccountId(id: string): boolean {
  return typeof id === 'string' && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id));
}

function invalidId(): Observable<never> {
  return throwError(() => new ApiError(400, 'BAD_REQUEST', ADMIN_ACCOUNT_MESSAGES.invalidId));
}

function context(options?: AdminAccountOptions): HttpContext {
  return new HttpContext().set(HANDLE_ERROR_INLINE, options?.handleErrorInline ?? false);
}

function readAccount(response: AccountResponse, expectedId: string, message: string): Account {
  const account = toAccount(response);
  if (account === null || account.id !== expectedId) {
    throw new ApiError(502, 'INVALID_RESPONSE', message);
  }
  return account;
}

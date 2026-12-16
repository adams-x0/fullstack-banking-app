import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { filter, map, Observable, throwError, type MonoTypeOperatorFunction } from 'rxjs';
import { ApiError } from '../../../core/models/api-error.model';
import { SessionService } from '../../../core/services/session.service';
import { toAccount, type Account } from '../models/account.model';
import type { AccountResponse } from '../models/account-response.model';

const ACCOUNTS_URL = '/api/accounts';

/**
 * Reads the signed-in customer's bank accounts from the Spring Boot API.
 *
 * - Returns clean Account models (see account.model.ts), never raw server data.
 * - Errors are not handled here: errorInterceptor turns every failure into an
 *   ApiError (401, 403, 404, 500, or status 0 for no connection) and shows the
 *   shared banner. Callers can check error.status, e.g. 404 = "not found or not yours".
 * - Nothing is stored, so there is no account data left behind after logout.
 */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);

  /** GET /api/accounts: every account the signed-in customer owns. */
  getAccounts(): Observable<Account[]> {
    return this.http.get<AccountResponse[]>(ACCOUNTS_URL).pipe(
      this.onlyForSameUser(),
      map((responses) =>
        (Array.isArray(responses) ? responses : [])
          .map(toAccount)
          .filter((account): account is Account => account !== null),
      ),
    );
  }

  /** GET /api/accounts/{id}: one account. Fails with status 404 if it doesn't exist or isn't theirs. */
  getAccountById(id: string): Observable<Account> {
    if (!/^[1-9]\d*$/.test(id)) {
      return throwError(
        () => new ApiError(400, 'BAD_REQUEST', 'A valid account ID is required.'),
      );
    }
    return this.http.get<AccountResponse>(`${ACCOUNTS_URL}/${id}`).pipe(
      this.onlyForSameUser(),
      map((response) => {
        const account = toAccount(response);
        if (account === null) {
          throw new ApiError(502, 'INVALID_RESPONSE', 'The account information could not be read.');
        }
        return account;
      }),
    );
  }

  /**
   * Drops a response if a different user signed in (or out) while it was loading,
   * so one person's accounts can never appear for the next person.
   */
  private onlyForSameUser<T>(): MonoTypeOperatorFunction<T> {
    const userIdAtStart = this.session.user()?.userId ?? null;
    return filter(() => (this.session.user()?.userId ?? null) === userIdAtStart);
  }
}
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, linkedSignal } from '@angular/core';
import { FINANCIAL_ACTIONS, type FinancialAction } from '../models/account-action.model';
import { hasEligibleAccount } from '../utils/account-eligibility.utils';
import { defer, EMPTY, filter, map, type Observable, tap, throwError } from 'rxjs';
import { ApiError } from '../../../core/models/api-error.model';
import { SessionService } from '../../../core/services/session.service';
import { toAccount, uniqueAccounts, type Account } from '../models/account.model';
import type { AccountResponse } from '../models/account-response.model';

const ACCOUNTS_URL = '/api/accounts';

/**
 * Reads the signed-in customer's bank accounts from the Spring Boot API.
 *
 * - Returns clean Account models (see account.model.ts), never raw server data.
 * - Errors are not handled here: errorInterceptor turns every failure into an
 *   ApiError (401, 403, 404, 500, or status 0 for no connection) and shows the
 *   shared banner. Callers can check error.status, e.g. 404 = "not found or not yours".
 * - Only eligible action names are shared with navigation. Account records stay with the view.
 */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);

  private readonly eligible = linkedSignal({
    source: this.session.user,
    computation: (): readonly FinancialAction[] => [],
  });
  readonly eligibleTransactions = this.eligible.asReadonly();

  /** GET /api/accounts: every account the signed-in customer owns. */
  getAccounts(): Observable<Account[]> {
    return this.forCurrentSession((expectedUserId) =>
      this.http.get<AccountResponse[]>(ACCOUNTS_URL, {
        headers: {'X-Expected-User-Id': expectedUserId },
      }),
    ).pipe(
      map((responses) => {
        if (!Array.isArray(responses)) {
          throw new ApiError(502, 'INVALID_RESPONSE', 'The account list could not be read.');
        }
        const accounts = responses
          .map(toAccount)
          .filter((account): account is Account => account !== null);
        if (responses.length && !accounts.length) {
          throw new ApiError(502, 'INVALID_RESPONSE', 'The account list could not be read.');
        }
        return uniqueAccounts(accounts);
      }),
      tap((accounts) => this.updateEligibility(accounts)),
    );
  }

  /** GET /api/accounts/{id}: one account. Fails with status 404 if it doesn't exist or isn't theirs. */
  getAccountById(id: string): Observable<Account> {
    if (!/^[1-9]\d*$/.test(id)) {
      return throwError(() => new ApiError(400, 'BAD_REQUEST', 'A valid account ID is required.'));
    }
    return this.forCurrentSession((expectedUserId) =>
      this.http.get<AccountResponse>(`${ACCOUNTS_URL}/${id}`, {
        headers: {'X-Expected-User-Id': expectedUserId },
      }),
    ).pipe(
      map((response) => {
        const account = toAccount(response);
        if (account === null || account.id !== id) {
          throw new ApiError(502, 'INVALID_RESPONSE', 'The account information could not be read.');
        }
        this.updateEligibility([account]);
        return account;
      }),
    );
  }

  private updateEligibility(accounts: readonly Account[]) {
    this.eligible.set(FINANCIAL_ACTIONS.filter((action) => hasEligibleAccount(accounts, action)));
  }

  // A new login has a new identity object even if the user ID is unchanged.
  private forCurrentSession<T>(
    makeRequest: (expectedUserId: string) => Observable<T>,
    ): Observable<T> {
    const identity = this.session.user();

    return defer(() => {
      if (this.session.user() !== identity) return EMPTY;

      this.eligible.set([]);

      // Send the identity the UI expects. Spring compares it with its own
      // authenticated principal. The header never grants access to an account.
      const expectedUserId = String(identity?.userId ?? -1);

      return makeRequest(expectedUserId).pipe(
        // A login or logout in this tab can also make a pending result stale.
        filter(() => this.session.user() === identity));
    });
  }
}

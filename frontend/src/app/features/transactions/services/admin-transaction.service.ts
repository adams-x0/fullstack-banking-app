import { Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { toAccount, uniqueAccounts, type Account } from '../../accounts/models/account.model';
import type { AccountResponse } from '../../accounts/models/account-response.model';
import type { TransactionOptions } from '../models/transaction.model';
import { errorContext, TransactionClient } from './transaction-client';

/** The administrator endpoints. Spring Security allows /api/v1/bank/** to ADMIN only. */
const ADMIN_ACCOUNTS_URL = '/api/v1/bank/accounts';

/**
 * An administrator's view of every account, and deposits, withdrawals and transfers on any
 * of them: POST /api/v1/bank/accounts/{id}/deposit, /{id}/withdraw and /transfer.
 *
 * Unlike customers, an admin needs no ownership of the accounts; the backend still requires
 * APPROVED accounts, enough funds and the balance limit. See TransactionClient for the shared
 * rules (checks first, sends once, never retries). Customer pages must never inject this.
 */
@Injectable({ providedIn: 'root' })
export class AdminTransactionService extends TransactionClient {
  protected readonly accountsUrl = ADMIN_ACCOUNTS_URL;

  /** GET /api/v1/bank/accounts: every account, as clean Account models. */
  getAccounts(options?: TransactionOptions): Observable<Account[]> {
    return this.http
      .get<AccountResponse[]>(ADMIN_ACCOUNTS_URL, { context: errorContext(options) })
      .pipe(
        map((responses) =>
          uniqueAccounts(
            (Array.isArray(responses) ? responses : [])
              .map(toAccount)
              .filter((account): account is Account => account !== null),
          ),
        ),
      );
  }
}

import { Injectable, inject } from '@angular/core';
import { AdminAccountService, ADMIN_ACCOUNTS_URL } from '../../admin/services/admin-account.service';
import type { TransactionOptions } from '../models/transaction.model';
import { TransactionClient } from './transaction-client';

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

  private readonly accounts = inject(AdminAccountService);

  getAccounts(options?: TransactionOptions) {
    return this.accounts.getAccounts(options);
  }
}

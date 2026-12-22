import { Injectable, inject } from '@angular/core';
import { throwError } from 'rxjs';
import { ApiError } from '../../../core/models/api-error.model';
import { AdminTransactionService } from '../../transactions/services/admin-transaction.service';
import { parseAmount } from '../../transactions/utils/transaction-validation.utils';
import { AdminAccountService } from './admin-account.service';

/** Compatibility entry points for alexnew. Amounts here are in dollars. */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly accounts = inject(AdminAccountService);
  private readonly transactions = inject(AdminTransactionService);

  cancelAccount(id: number | string) {
    return this.accounts.cancelAccount(String(id));
  }

  adminTransfer(fromId: number | string, toId: number | string, amt: number) {
    const amount = parseAmount(amt);
    if (!amount.valid) return throwError(() => new ApiError(400, 'BAD_REQUEST', amount.message));
    return this.transactions.transfer({
      sourceAccountId: String(fromId),
      destinationAccountId: String(toId),
      amountCents: amount.value,
    });
  }
}

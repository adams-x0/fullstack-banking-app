import { formatBalance, type Account } from '../accounts/models/account.model';
import { allowsBankingOperations } from '../accounts/models/account-status.model';

export type DashboardAccounts =
  | { state: 'loading' | 'error' }
  | {
      state: 'loaded';
      accounts: readonly Account[];
      approved: number;
      pending: readonly Account[];
      balance: string;
    };

export function summarizeAccounts(rows: readonly Account[]): DashboardAccounts {
  const accounts = [...new Map(rows.map((account) => [account.id, account])).values()];
  const approved = accounts.filter((account) => allowsBankingOperations(account.status));
  const pending = accounts.filter((account) => account.status === 'PENDING');
  let cents = 0;
  for (const { balanceCents } of approved) {
    // Never present a partial total as the combined balance.
    if (
      balanceCents === null ||
      !Number.isSafeInteger(balanceCents) ||
      !Number.isSafeInteger(cents + balanceCents)
    ) {
      return {
        state: 'loaded',
        accounts,
        approved: approved.length,
        pending,
        balance: formatBalance(null),
      };
    }
    cents += balanceCents;
  }
  return {
    state: 'loaded',
    accounts,
    approved: approved.length,
    pending,
    balance: formatBalance(cents),
  };
}

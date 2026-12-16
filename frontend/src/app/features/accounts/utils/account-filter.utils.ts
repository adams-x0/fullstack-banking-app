import { DEFAULT_ACCOUNT_FILTER, type AccountFilter } from '../models/account-filter.model';
import type { Account } from '../models/account.model';

/*
 * Search and filtering for accounts the customer already has on screen.
 * These functions never call the API and never change the accounts they are given.
 */

/** True when the account ID contains the search text. Blank search matches every account. */
export function matchesSearch(account: Account, search: string): boolean {
  const term = search.trim();
  // IDs are compared as text, so long IDs never lose digits.
  return term === '' || account.id.includes(term);
}

export function matchesAccountType(account: Account, type: AccountFilter['accountType']): boolean {
  return type === 'ALL' || account.type === type;
}

/** An UNKNOWN status never matches a specific status such as APPROVED. */
export function matchesAccountStatus(
  account: Account,
  status: AccountFilter['accountStatus'],
): boolean {
  return status === 'ALL' || account.status === status;
}

/** The accounts that match every active criterion (search AND type AND status), as a new array. */
export function filterAccounts(accounts: readonly Account[], filter: AccountFilter): Account[] {
  return accounts.filter(
    (account) =>
      matchesSearch(account, filter.search) &&
      matchesAccountType(account, filter.accountType) &&
      matchesAccountStatus(account, filter.accountStatus),
  );
}

/** True when any search or filter is narrowing the list. */
export function hasActiveFilters(filter: AccountFilter): boolean {
  return (
    filter.search.trim() !== DEFAULT_ACCOUNT_FILTER.search ||
    filter.accountType !== DEFAULT_ACCOUNT_FILTER.accountType ||
    filter.accountStatus !== DEFAULT_ACCOUNT_FILTER.accountStatus
  );
}
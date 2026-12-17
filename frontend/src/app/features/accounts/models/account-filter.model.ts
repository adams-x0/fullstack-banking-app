import type { AccountStatus } from './account-status.model';
import type { AccountType } from './account-type.model';

/** What the customer is searching and filtering by on the account list. */
export interface AccountFilter {
  /** Full or partial account ID, e.g. "100". Blank = no search. */
  search: string;
  accountType: AccountType | 'ALL';
  accountStatus: AccountStatus | 'ALL';
}

/** No search and no filters: every account is shown. */
export const DEFAULT_ACCOUNT_FILTER: Readonly<AccountFilter> = Object.freeze({
  search: '',
  accountType: 'ALL',
  accountStatus: 'ALL',
});

export interface FilterOption<T extends string> {
  value: T;
  label: string;
}

export const ACCOUNT_TYPE_OPTIONS: readonly FilterOption<AccountFilter['accountType']>[] = [
  { value: 'ALL', label: 'All Account Types' },
  { value: 'INDIVIDUAL', label: 'Individual' },
  { value: 'JOINT', label: 'Joint' },
];

/** UNKNOWN is not offered: an account with an unexpected status appears only under "All Statuses". */
export const ACCOUNT_STATUS_OPTIONS: readonly FilterOption<AccountFilter['accountStatus']>[] = [
  { value: 'ALL', label: 'All Statuses' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'DENIED', label: 'Denied' },
  { value: 'CANCELLED', label: 'Cancelled' },
];
import type { AccountStatus as DisplayAccountStatus } from '../../../shared/components/account-status-badge/account-status-badge';

/**
 * Account lifecycle statuses the backend uses (accounts.status).
 * These are NOT ownership or invitation statuses (account_owners.ownership_status).
 */
export type AccountStatus = Exclude<DisplayAccountStatus, 'UNKNOWN'>;

export const ACCOUNT_STATUSES = [
  'PENDING',
  'APPROVED',
  'DENIED',
  'CANCELLED',
] as const satisfies readonly AccountStatus[];

/** True only for a known lifecycle status. */
export function isAccountStatus(value: unknown): value is AccountStatus {
  return typeof value === 'string' && (ACCOUNT_STATUSES as readonly string[]).includes(value);
}

/** Any value from the server, as a status the badge can show. Unknown values become 'UNKNOWN'. */
export function toDisplayStatus(value: unknown): DisplayAccountStatus {
  return isAccountStatus(value) ? value : 'UNKNOWN';
}

/** Only approved accounts may be used for deposits, withdrawals and transfers. */
export function allowsBankingOperations(status: DisplayAccountStatus): boolean {
  return status === 'APPROVED';
}
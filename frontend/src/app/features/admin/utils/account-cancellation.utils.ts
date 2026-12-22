import { formatBalance, type Account } from '../../accounts/models/account.model';
import { isAccountType } from '../../accounts/models/account-type.model';

/*
 * Whether the admin pages offer "Cancel account" for an account, and why not.
 *
 * Mirrors the backend's AccountService.cancelAccount: only PENDING or APPROVED accounts
 * with a balance of exactly zero can be cancelled. This only decides what is offered: the
 * backend checks again under a lock, and its answer is the one that counts (the account
 * may have changed since the page loaded).
 */

export interface CancellationAvailability {
  allowed: boolean;
  /** Why cancellation is not offered. Absent when it is. */
  reason?: string;
}

export const CANCELLATION_MESSAGES = {
  missing: 'Account information is currently unavailable.',
  cancelled: 'This account is already cancelled.',
  denied: 'Denied applications cannot be cancelled.',
  unknownStatus: "This account's status could not be verified, so it cannot be cancelled here.",
  unknownBalance:
    'The balance could not be verified. Only accounts with a $0.00 balance can be cancelled.',
} as const;

export function getCancellationAvailability(
  account: Account | null | undefined,
): CancellationAvailability {
  if (
    account == null ||
    typeof account.id !== 'string' ||
    !/^[1-9]\d*$/.test(account.id) ||
    !isAccountType(account.type)
  ) {
    return { allowed: false, reason: CANCELLATION_MESSAGES.missing };
  }
  switch (account.status) {
    case 'PENDING':
    case 'APPROVED':
      break;
    case 'CANCELLED':
      return { allowed: false, reason: CANCELLATION_MESSAGES.cancelled };
    case 'DENIED':
      return { allowed: false, reason: CANCELLATION_MESSAGES.denied };
    default:
      return { allowed: false, reason: CANCELLATION_MESSAGES.unknownStatus };
  }
  const balance = account.balanceCents;
  if (balance === null || !Number.isSafeInteger(balance)) {
    return { allowed: false, reason: CANCELLATION_MESSAGES.unknownBalance };
  }
  if (balance !== 0) {
    return {
      allowed: false,
      reason: `The balance must be $0.00 before cancellation. Current balance: ${formatBalance(balance)}.`,
    };
  }
  return { allowed: true };
}

export function canCancelAccount(account: Account | null | undefined): boolean {
  return getCancellationAvailability(account).allowed;
}

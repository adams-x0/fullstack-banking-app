import type {
  AccountActionAvailability,
  AccountActions,
} from '../models/account-action-availability.model';
import {
  FINANCIAL_ACTIONS,
  type AccountAction,
  type FinancialAction,
} from '../models/account-action.model';
import { allowsBankingOperations } from '../models/account-status.model';
import { isAccountType } from '../models/account-type.model';
import type { Account } from '../models/account.model';

/*
 * The one place that decides which account actions the frontend offers.
 *
 * Matches the Spring Boot rules (TransactionService): money operations need an APPROVED
 * account that the customer owns with ACCEPTED ownership. GET /api/accounts only returns
 * accounts with accepted ownership, so any account given here is already accessible.
 *
 * These are pure functions: they never call the API, never change the accounts, and never
 * guarantee success. The backend still checks ownership, status, amounts and funds.
 */

/** Messages shown when an action is not available. */
export const ACTION_UNAVAILABLE_MESSAGES = {
  noApprovedAccount: 'You need an approved bank account to perform this operation.',
  pending: 'Financial operations are unavailable until this account is approved.',
  denied: 'Financial operations are unavailable because this account application was denied.',
  cancelled: 'Financial operations are unavailable because this account has been cancelled.',
  unknown: 'Account eligibility could not be verified.',
  missing: 'Account information is currently unavailable.',
  loading: 'Please wait while account eligibility is verified.',
} as const;

const ALLOWED: AccountActionAvailability = Object.freeze({ allowed: true });

function notAllowed(reason: string): AccountActionAvailability {
  return { allowed: false, reason };
}

/** True only for a real account object with a valid ID and a known type. */
function isVerifiedAccount(account: Account | null | undefined): account is Account {
  return (
    account != null &&
    typeof account.id === 'string' &&
    /^[1-9]\d*$/.test(account.id) &&
    isAccountType(account.type)
  );
}

export function isApprovedAccount(account: Account | null | undefined): boolean {
  return isVerifiedAccount(account) && allowsBankingOperations(account.status);
}

/** Every valid account can open its details page, including one with an UNKNOWN status. */
export function canViewAccountDetails(account: Account | null | undefined): boolean {
  return getActionAvailability(account, 'VIEW_DETAILS').allowed;
}

export function canDeposit(account: Account | null | undefined): boolean {
  return getActionAvailability(account, 'DEPOSIT').allowed;
}

export function canWithdraw(account: Account | null | undefined): boolean {
  return getActionAvailability(account, 'WITHDRAW').allowed;
}

/** Whether the account can be the source of a transfer. */
export function canTransfer(account: Account | null | undefined): boolean {
  return getActionAvailability(account, 'TRANSFER').allowed;
}

/** Whether one account supports an action, with the reason when it doesn't. */
export function getActionAvailability(
  account: Account | null | undefined,
  action: AccountAction,
): AccountActionAvailability {
  if (!isVerifiedAccount(account)) {
    return notAllowed(ACTION_UNAVAILABLE_MESSAGES.missing);
  }
  if (action === 'VIEW_DETAILS') {
    return ALLOWED;
  }
  // A zero balance is fine here: the transaction pages check amounts and funds.
  switch (account.status) {
    case 'APPROVED':
      return ALLOWED;
    case 'PENDING':
      return notAllowed(ACTION_UNAVAILABLE_MESSAGES.pending);
    case 'DENIED':
      return notAllowed(ACTION_UNAVAILABLE_MESSAGES.denied);
    case 'CANCELLED':
      return notAllowed(ACTION_UNAVAILABLE_MESSAGES.cancelled);
    default:
      return notAllowed(ACTION_UNAVAILABLE_MESSAGES.unknown);
  }
}

/** Every action for one account, for the account list and details pages. */
export function getAccountActions(account: Account | null | undefined): AccountActions {
  const [deposit, withdraw, transfer] = FINANCIAL_ACTIONS.map((action) =>
    getActionAvailability(account, action),
  );
  return {
    viewDetails: canViewAccountDetails(account),
    deposit: deposit.allowed,
    withdraw: withdraw.allowed,
    transfer: transfer.allowed,
    restriction: deposit.reason ?? withdraw.reason ?? transfer.reason ?? null,
  };
}

/** The accounts that support an action, as a new array (e.g. the choices on a deposit page). */
export function getEligibleAccounts(
  accounts: readonly Account[] | null | undefined,
  action: AccountAction,
): Account[] {
  return (accounts ?? []).filter((account) => getActionAvailability(account, action).allowed);
}

/** True when at least one account supports the action. */
export function hasEligibleAccount(
  accounts: readonly Account[] | null | undefined,
  action: AccountAction,
): boolean {
  return (accounts ?? []).some((account) => getActionAvailability(account, action).allowed);
}

/**
 * Whether a financial action can be offered for a whole account collection, e.g. the
 * dashboard's quick actions. Nothing is allowed while loading or after a failed load.
 */
export function getCollectionAvailability(
  state: 'loading' | 'error' | 'loaded',
  accounts: readonly Account[] | null | undefined,
  action: FinancialAction,
): AccountActionAvailability {
  if (state === 'loading') {
    return notAllowed(ACTION_UNAVAILABLE_MESSAGES.loading);
  }
  if (state === 'error') {
    return notAllowed(ACTION_UNAVAILABLE_MESSAGES.missing);
  }
  return hasEligibleAccount(accounts, action)
    ? ALLOWED
    : notAllowed(ACTION_UNAVAILABLE_MESSAGES.noApprovedAccount);
}

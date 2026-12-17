import type { AccountCardData } from '../../../shared/components/account-card/account-card';
import type { AccountStatus as DisplayAccountStatus } from '../../../shared/components/account-status-badge/account-status-badge';
import type { AccountOwnership } from './account-owner.model';
import type { AccountResponse } from './account-response.model';
import { toDisplayStatus } from './account-status.model';
import { isAccountType, type AccountType } from './account-type.model';

/** A bank account as the rest of the app uses it. Build one with toAccount(). */
export interface Account {
  /** Kept as text: an ID is a label, never used in arithmetic. */
  id: string;
  type: AccountType;
  /** 'UNKNOWN' when the server sent a status we don't recognise. */
  status: DisplayAccountStatus;
  /** Balance in whole cents (12550 = $125.50). null = not available, which is NOT the same as $0.00. */
  balanceCents: number | null;
  appliedAt: string;
  reviewedAt: string | null;
  ownership: AccountOwnership;
}

/**
 * Converts one server response into an Account.
 * Returns null when the record cannot be shown safely
 * (missing or invalid ID, or an account type we don't know).
 */
export function toAccount(response: AccountResponse): Account | null {
  if (!response || !Number.isSafeInteger(response.accountId) || response.accountId <= 0) {
    return null;
  }
  if (!isAccountType(response.accountType)) {
    return null;
  }
  return {
    id: String(response.accountId),
    type: response.accountType,
    status: toDisplayStatus(response.status),
    balanceCents: toCents(response.balance),
    appliedAt: response.appliedAt,
    reviewedAt: response.reviewedAt ?? null,
    ownership: {
      appliedByUserId: response.appliedBy,
      reviewedByUserId: response.reviewedBy ?? null,
    },
  };
}

/**
 * A server balance (e.g. 125.5) in whole cents (12550).
 * The database allows at most 15 digits (NUMERIC(15,2)), which stays well
 * inside the range where JavaScript numbers are exact, so no cent is lost.
 */
export function toCents(balance: unknown): number | null {
  if (typeof balance !== 'number' || !Number.isFinite(balance)) {
    return null;
  }
  return Math.round(balance * 100);
}

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Cents as text for the screen: 12550 → "$125.50", 0 → "$0.00", null → "Balance unavailable". */
export function formatBalance(balanceCents: number | null): string {
  return balanceCents === null ? 'Balance unavailable' : usd.format(balanceCents / 100);
}

/** The shape Kaveh's <app-account-card> expects. */
export function toAccountCardData(account: Account): AccountCardData {
  return {
    id: account.id,
    type: account.type,
    status: account.status,
    balanceText: formatBalance(account.balanceCents),
  };
}

// Keep the last row per ID so repeated records cannot inflate counts or balances.
export function uniqueAccounts(accounts: readonly Account[]): Account[] {
  return [...new Map(accounts.map((account) => [account.id, account])).values()];
}

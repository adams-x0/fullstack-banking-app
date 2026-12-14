import type { AccountResponse } from './account-response.model';
import { ACCOUNT_STATUSES, allowsBankingOperations, toDisplayStatus } from './account-status.model';
import { formatBalance, toAccount, toAccountCardData, toCents } from './account.model';

/** A valid server response; each test changes only what it needs. */
function response(changes: Partial<AccountResponse> = {}): AccountResponse {
  return {
    accountId: 1001,
    accountType: 'INDIVIDUAL',
    balance: 125.5,
    status: 'APPROVED',
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    appliedBy: 7,
    reviewedBy: 3,
    ...changes,
  };
}

describe('account statuses', () => {
  it('keeps every backend lifecycle status', () => {
    for (const status of ACCOUNT_STATUSES) {
      expect(toDisplayStatus(status)).toBe(status);
    }
  });

  it('turns an unexpected status into UNKNOWN', () => {
    expect(toDisplayStatus('FROZEN')).toBe('UNKNOWN');
    expect(toDisplayStatus(null)).toBe('UNKNOWN');
    // An ownership/invitation status is not an account status.
    expect(toDisplayStatus('ACCEPTED')).toBe('UNKNOWN');
  });

  it('allows banking operations only for approved accounts', () => {
    expect(allowsBankingOperations('APPROVED')).toBe(true);
    for (const status of ['PENDING', 'DENIED', 'CANCELLED', 'UNKNOWN'] as const) {
      expect(allowsBankingOperations(status)).toBe(false);
    }
  });
});

describe('toAccount', () => {
  it('maps an individual account', () => {
    expect(toAccount(response())).toEqual({
      id: '1001',
      type: 'INDIVIDUAL',
      status: 'APPROVED',
      balanceCents: 12550,
      appliedAt: '2026-12-01T10:00:00Z',
      reviewedAt: '2026-12-02T09:00:00Z',
      ownership: { appliedByUserId: 7, reviewedByUserId: 3 },
    });
  });

  it('maps a joint, pending account with no reviewer yet', () => {
    const account = toAccount(
      response({ accountType: 'JOINT', status: 'PENDING', reviewedAt: null, reviewedBy: null }),
    );
    expect(account?.type).toBe('JOINT');
    expect(account?.status).toBe('PENDING');
    expect(account?.reviewedAt).toBeNull();
    expect(account?.ownership).toEqual({ appliedByUserId: 7, reviewedByUserId: null });
  });

  it('keeps an unexpected status as UNKNOWN instead of failing', () => {
    expect(toAccount(response({ status: 'FROZEN' }))?.status).toBe('UNKNOWN');
  });

  it('rejects records it cannot show safely', () => {
    expect(toAccount(response({ accountType: 'SAVINGS' }))).toBeNull();
    expect(toAccount(response({ accountId: 0 }))).toBeNull();
    expect(toAccount(response({ accountId: 2 ** 53 }))).toBeNull();
  });

  it('keeps the account ID as text', () => {
    expect(toAccount(response({ accountId: 9007199254740991 }))?.id).toBe('9007199254740991');
  });
});

describe('balances', () => {
  it('stores whole cents so no cent is lost', () => {
    expect(toCents(125.5)).toBe(12550);
    expect(toCents(0.1 + 0.2)).toBe(30);
    expect(toCents(9999999999999.99)).toBe(999999999999999);
  });

  it('shows a zero balance as $0.00', () => {
    expect(formatBalance(toCents(0))).toBe('$0.00');
  });

  it('never shows a missing balance as $0.00', () => {
    expect(toCents(null)).toBeNull();
    expect(toCents(undefined)).toBeNull();
    expect(toCents(Number.NaN)).toBeNull();
    expect(formatBalance(null)).toBe('Balance unavailable');
  });

  it('formats large balances exactly', () => {
    expect(formatBalance(toCents(9999999999999.99))).toBe('$9,999,999,999,999.99');
  });
});

describe('toAccountCardData', () => {
  it('gives the shared account card what it needs', () => {
    const account = toAccount(response({ accountType: 'JOINT', balance: 0 }))!;
    expect(toAccountCardData(account)).toEqual({
      id: '1001',
      type: 'JOINT',
      status: 'APPROVED',
      balanceText: '$0.00',
    });
  });
});
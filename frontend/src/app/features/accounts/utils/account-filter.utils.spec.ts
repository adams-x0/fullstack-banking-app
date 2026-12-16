import { DEFAULT_ACCOUNT_FILTER, type AccountFilter } from '../models/account-filter.model';
import type { Account } from '../models/account.model';
import {
  filterAccounts,
  hasActiveFilters,
  matchesAccountStatus,
  matchesAccountType,
  matchesSearch,
} from './account-filter.utils';

function account(
  id: string,
  type: Account['type'],
  status: Account['status'],
  balanceCents: number,
): Account {
  return {
    id,
    type,
    status,
    balanceCents,
    appliedAt: '2026-12-01T12:00:00Z',
    reviewedAt: null,
    ownership: { appliedByUserId: 7, reviewedByUserId: null },
  };
}

/** The example account collection from the BANK-45 ticket. */
const ACCOUNTS: readonly Account[] = Object.freeze([
  account('10001', 'INDIVIDUAL', 'APPROVED', 750000),
  account('10002', 'JOINT', 'APPROVED', 500000),
  account('10003', 'INDIVIDUAL', 'PENDING', 0),
  account('20001', 'JOINT', 'DENIED', 0),
  account('20002', 'INDIVIDUAL', 'CANCELLED', 0),
]);

function filter(changes: Partial<AccountFilter> = {}): AccountFilter {
  return { ...DEFAULT_ACCOUNT_FILTER, ...changes };
}

const ids = (accounts: readonly Account[]) => accounts.map((a) => a.id);

describe('filterAccounts', () => {
  it.each([
    ['', 'ALL', 'ALL', 5],
    ['100', 'ALL', 'ALL', 3],
    ['', 'JOINT', 'ALL', 2],
    ['', 'ALL', 'APPROVED', 2],
    ['100', 'JOINT', 'APPROVED', 1],
    ['200', 'INDIVIDUAL', 'CANCELLED', 1],
    ['999', 'ALL', 'ALL', 0],
  ] as const)(
    'matches the ticket example: search "%s", type %s, status %s -> %i accounts',
    (search, accountType, accountStatus, expected) => {
      expect(filterAccounts(ACCOUNTS, { search, accountType, accountStatus })).toHaveLength(
        expected,
      );
    },
  );

  it('shows every account with the default filter', () => {
    expect(ids(filterAccounts(ACCOUNTS, DEFAULT_ACCOUNT_FILTER))).toEqual(ids(ACCOUNTS));
  });

  it('combines search and type', () => {
    expect(
      ids(filterAccounts(ACCOUNTS, filter({ search: '100', accountType: 'INDIVIDUAL' }))),
    ).toEqual(['10001', '10003']);
  });

  it('combines search and status', () => {
    expect(
      ids(filterAccounts(ACCOUNTS, filter({ search: '2000', accountStatus: 'DENIED' }))),
    ).toEqual(['20001']);
  });

  it('combines type and status', () => {
    expect(
      ids(filterAccounts(ACCOUNTS, filter({ accountType: 'JOINT', accountStatus: 'APPROVED' }))),
    ).toEqual(['10002']);
  });

  it.each([
    ['PENDING', ['10003']],
    ['APPROVED', ['10001', '10002']],
    ['DENIED', ['20001']],
    ['CANCELLED', ['20002']],
  ] as const)('filters %s accounts', (accountStatus, expected) => {
    expect(ids(filterAccounts(ACCOUNTS, filter({ accountStatus })))).toEqual(expected);
  });

  it.each([
    ['INDIVIDUAL', ['10001', '10003', '20002']],
    ['JOINT', ['10002', '20001']],
  ] as const)('filters %s accounts', (accountType, expected) => {
    expect(ids(filterAccounts(ACCOUNTS, filter({ accountType })))).toEqual(expected);
  });

  it('returns a new array and leaves the original accounts untouched', () => {
    const before = structuredClone(ACCOUNTS);
    const result = filterAccounts(ACCOUNTS, filter({ accountType: 'JOINT' }));
    expect(result).not.toBe(ACCOUNTS);
    expect(ACCOUNTS).toEqual(before);
    expect(result[0]).toBe(ACCOUNTS[1]);
  });
});

describe('matchesSearch', () => {
  const one = account('10001', 'INDIVIDUAL', 'APPROVED', 0);

  it('matches an exact and a partial ID', () => {
    expect(matchesSearch(one, '10001')).toBe(true);
    expect(matchesSearch(one, '0001')).toBe(true);
    expect(matchesSearch(one, '10002')).toBe(false);
  });

  it('ignores spaces before and after the search', () => {
    expect(matchesSearch(one, '  100  ')).toBe(true);
  });

  it('treats an empty or blank search as no search', () => {
    expect(matchesSearch(one, '')).toBe(true);
    expect(matchesSearch(one, '   ')).toBe(true);
  });

  it('compares long IDs as text, without losing digits', () => {
    // 9007199254740993 cannot be stored exactly as a JavaScript number.
    const big = account('9007199254740993', 'INDIVIDUAL', 'APPROVED', 0);
    expect(matchesSearch(big, '9007199254740993')).toBe(true);
    expect(matchesSearch(big, '9007199254740992')).toBe(false);
  });
});

describe('matchesAccountType and matchesAccountStatus', () => {
  it('match everything for ALL', () => {
    const joint = account('1', 'JOINT', 'PENDING', 0);
    expect(matchesAccountType(joint, 'ALL')).toBe(true);
    expect(matchesAccountStatus(joint, 'ALL')).toBe(true);
  });

  it('never treat an UNKNOWN status as approved', () => {
    const unknown = account('1', 'INDIVIDUAL', 'UNKNOWN', 0);
    expect(matchesAccountStatus(unknown, 'APPROVED')).toBe(false);
    expect(matchesAccountStatus(unknown, 'ALL')).toBe(true);
  });
});

describe('hasActiveFilters', () => {
  it('is false for the default filter and a blank search', () => {
    expect(hasActiveFilters(DEFAULT_ACCOUNT_FILTER)).toBe(false);
    expect(hasActiveFilters(filter({ search: '   ' }))).toBe(false);
  });

  it('is true when any criterion is set', () => {
    expect(hasActiveFilters(filter({ search: '1' }))).toBe(true);
    expect(hasActiveFilters(filter({ accountType: 'JOINT' }))).toBe(true);
    expect(hasActiveFilters(filter({ accountStatus: 'DENIED' }))).toBe(true);
  });
});

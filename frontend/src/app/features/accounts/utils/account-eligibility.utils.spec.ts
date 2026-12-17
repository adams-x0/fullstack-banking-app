import type { Account } from '../models/account.model';
import {
  ACTION_UNAVAILABLE_MESSAGES as MESSAGES,
  canDeposit,
  canTransfer,
  canViewAccountDetails,
  canWithdraw,
  getAccountActions,
  getActionAvailability,
  getCollectionAvailability,
  getEligibleAccounts,
  hasEligibleAccount,
  isApprovedAccount,
} from './account-eligibility.utils';

function account(changes: Partial<Account> = {}): Account {
  return {
    id: '1001',
    type: 'INDIVIDUAL',
    status: 'APPROVED',
    balanceCents: 750000,
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    ownership: { appliedByUserId: 7, reviewedByUserId: 3 },
    ...changes,
  };
}

describe('account eligibility', () => {
  describe('getActionAvailability', () => {
    it.each(['DEPOSIT', 'WITHDRAW', 'TRANSFER'] as const)(
      'allows %s on an approved account',
      (action) => {
        expect(getActionAvailability(account(), action)).toEqual({ allowed: true });
      },
    );

    it.each([
      ['PENDING', MESSAGES.pending],
      ['DENIED', MESSAGES.denied],
      ['CANCELLED', MESSAGES.cancelled],
      ['UNKNOWN', MESSAGES.unknown],
    ] as const)('blocks money actions on a %s account and says why', (status, reason) => {
      for (const action of ['DEPOSIT', 'WITHDRAW', 'TRANSFER'] as const) {
        expect(getActionAvailability(account({ status }), action)).toEqual({
          allowed: false,
          reason,
        });
      }
    });

    it('treats a status the frontend does not know as unverified, never as approved', () => {
      const odd = account({ status: 'FROZEN' as Account['status'] });
      expect(getActionAvailability(odd, 'DEPOSIT')).toEqual({
        allowed: false,
        reason: MESSAGES.unknown,
      });
    });

    it.each(['APPROVED', 'PENDING', 'DENIED', 'CANCELLED', 'UNKNOWN'] as const)(
      'lets every valid %s account open its details',
      (status) => {
        expect(getActionAvailability(account({ status }), 'VIEW_DETAILS')).toEqual({
          allowed: true,
        });
      },
    );

    it('does not block an approved account with a zero or unknown balance (the backend checks funds)', () => {
      expect(canWithdraw(account({ balanceCents: 0 }))).toBe(true);
      expect(canTransfer(account({ balanceCents: null }))).toBe(true);
    });

    it.each([
      ['null', null],
      ['undefined', undefined],
      ['an empty ID', account({ id: '' })],
      ['a non-numeric ID', account({ id: 'abc' })],
      ['a zero ID', account({ id: '0' })],
      ['a negative ID', account({ id: '-5' })],
      ['an unknown type', account({ type: 'SAVINGS' as Account['type'] })],
    ])('blocks every action for %s', (_label, value) => {
      for (const action of ['VIEW_DETAILS', 'DEPOSIT', 'WITHDRAW', 'TRANSFER'] as const) {
        expect(getActionAvailability(value, action)).toEqual({
          allowed: false,
          reason: MESSAGES.missing,
        });
      }
    });
  });

  describe('single-account helpers', () => {
    it('agree with getActionAvailability', () => {
      const approved = account();
      const pending = account({ status: 'PENDING' });
      expect([approved, pending].map(isApprovedAccount)).toEqual([true, false]);
      expect([approved, pending].map(canDeposit)).toEqual([true, false]);
      expect([approved, pending].map(canWithdraw)).toEqual([true, false]);
      expect([approved, pending].map(canTransfer)).toEqual([true, false]);
      expect([approved, pending].map(canViewAccountDetails)).toEqual([true, true]);
      expect(isApprovedAccount(null)).toBe(false);
    });
  });

  describe('getAccountActions', () => {
    it('allows everything on an approved account with no restriction', () => {
      expect(getAccountActions(account())).toEqual({
        viewDetails: true,
        deposit: true,
        withdraw: true,
        transfer: true,
        restriction: null,
      });
    });

    it('keeps details but blocks money actions on a denied account', () => {
      expect(getAccountActions(account({ status: 'DENIED' }))).toEqual({
        viewDetails: true,
        deposit: false,
        withdraw: false,
        transfer: false,
        restriction: MESSAGES.denied,
      });
    });

    it('blocks everything when the account is missing', () => {
      expect(getAccountActions(null)).toEqual({
        viewDetails: false,
        deposit: false,
        withdraw: false,
        transfer: false,
        restriction: MESSAGES.missing,
      });
    });
  });

  describe('collections', () => {
    const approved = account({ id: '1' });
    const pending = account({ id: '2', status: 'PENDING' });
    const cancelled = account({ id: '3', status: 'CANCELLED' });

    it('returns only the eligible accounts, as a new array, without changing the input', () => {
      const accounts = Object.freeze([pending, approved, cancelled]);
      const eligible = getEligibleAccounts(accounts, 'DEPOSIT');
      expect(eligible).toEqual([approved]);
      expect(eligible).not.toBe(accounts);
      expect(accounts).toEqual([pending, approved, cancelled]);
    });

    it('handles empty and missing collections', () => {
      expect(getEligibleAccounts([], 'TRANSFER')).toEqual([]);
      expect(getEligibleAccounts(null, 'TRANSFER')).toEqual([]);
      expect(hasEligibleAccount(undefined, 'TRANSFER')).toBe(false);
    });

    it('finds an eligible account only when one is approved', () => {
      expect(hasEligibleAccount([pending, cancelled], 'WITHDRAW')).toBe(false);
      expect(hasEligibleAccount([pending, approved], 'WITHDRAW')).toBe(true);
    });

    it('counts every valid account as viewable', () => {
      expect(getEligibleAccounts([approved, pending, cancelled], 'VIEW_DETAILS')).toHaveLength(3);
    });
  });

  describe('getCollectionAvailability', () => {
    it('allows an action when at least one account is approved', () => {
      expect(
        getCollectionAvailability('loaded', [account({ status: 'PENDING' }), account()], 'DEPOSIT'),
      ).toEqual({
        allowed: true,
      });
    });

    it.each([
      ['no accounts', []],
      ['only unapproved accounts', [account({ status: 'PENDING' }), account({ status: 'DENIED' })]],
    ])('asks for an approved account when there are %s', (_label, accounts) => {
      expect(getCollectionAvailability('loaded', accounts, 'TRANSFER')).toEqual({
        allowed: false,
        reason: MESSAGES.noApprovedAccount,
      });
    });

    it('allows nothing while loading or after a failed load, even with approved accounts', () => {
      expect(getCollectionAvailability('loading', [account()], 'DEPOSIT')).toEqual({
        allowed: false,
        reason: MESSAGES.loading,
      });
      expect(getCollectionAvailability('error', [account()], 'DEPOSIT')).toEqual({
        allowed: false,
        reason: MESSAGES.missing,
      });
    });
  });
});

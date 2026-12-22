import type { Account } from '../../accounts/models/account.model';
import {
  canCancelAccount,
  CANCELLATION_MESSAGES,
  getCancellationAvailability,
} from './account-cancellation.utils';

function account(changes: Partial<Account> = {}): Account {
  return {
    id: '1001',
    type: 'INDIVIDUAL',
    status: 'APPROVED',
    balanceCents: 0,
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    ownership: { appliedByUserId: 42, reviewedByUserId: 3 },
    ...changes,
  };
}

describe('getCancellationAvailability', () => {
  it.each([
    ['PENDING', null],
    ['APPROVED', '2026-12-02T09:00:00Z'],
  ] as const)('allows a %s account with a $0.00 balance', (status, reviewedAt) => {
    const candidate = account({ status, reviewedAt });
    expect(getCancellationAvailability(candidate)).toEqual({ allowed: true });
    expect(canCancelAccount(candidate)).toBe(true);
  });

  it('allows a joint account on the same terms', () => {
    expect(canCancelAccount(account({ type: 'JOINT' }))).toBe(true);
  });

  it.each([
    ['CANCELLED', CANCELLATION_MESSAGES.cancelled],
    ['DENIED', CANCELLATION_MESSAGES.denied],
    ['UNKNOWN', CANCELLATION_MESSAGES.unknownStatus],
  ] as const)('refuses a %s account even with a $0.00 balance', (status, reason) => {
    expect(getCancellationAvailability(account({ status }))).toEqual({ allowed: false, reason });
  });

  it.each([
    [1, '$0.01'],
    [12550, '$125.50'],
    [-500, '-$5.00'],
  ])('refuses a balance of %i cents and shows it', (balanceCents, shown) => {
    const result = getCancellationAvailability(account({ balanceCents }));
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('must be $0.00');
    expect(result.reason).toContain(shown);
  });

  it.each([null, 0.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    'never treats an unverifiable balance (%s) as zero',
    (balanceCents) => {
      expect(getCancellationAvailability(account({ balanceCents }))).toEqual({
        allowed: false,
        reason: CANCELLATION_MESSAGES.unknownBalance,
      });
    },
  );

  it('reports the status first when both status and balance rule it out', () => {
    expect(getCancellationAvailability(account({ status: 'DENIED', balanceCents: 900 }))).toEqual({
      allowed: false,
      reason: CANCELLATION_MESSAGES.denied,
    });
  });

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a bad ID', account({ id: '0' })],
    ['an unknown type', account({ type: 'BUSINESS' as Account['type'] })],
  ])('refuses %s as missing account information', (_label, candidate) => {
    expect(getCancellationAvailability(candidate)).toEqual({
      allowed: false,
      reason: CANCELLATION_MESSAGES.missing,
    });
    expect(canCancelAccount(candidate)).toBe(false);
  });
});

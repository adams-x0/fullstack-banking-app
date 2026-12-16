import { TestBed } from '@angular/core/testing';
import type { Account } from '../../models/account.model';
import { AccountOwnershipInfo } from './account-ownership';

const CUSTOMER_ID = 7;
const OTHER_CUSTOMER_ID = 4242;
const EMPLOYEE_ID = 98765;

function account(changes: Partial<Account> = {}): Account {
  return {
    id: '1001',
    type: 'INDIVIDUAL',
    status: 'APPROVED',
    balanceCents: 750000,
    appliedAt: '2026-12-01T12:00:00Z',
    reviewedAt: '2026-12-02T12:00:00Z',
    ownership: { appliedByUserId: CUSTOMER_ID, reviewedByUserId: EMPLOYEE_ID },
    ...changes,
  };
}

function renderElement(value: Account, currentUserId: number | null = CUSTOMER_ID): HTMLElement {
  const fixture = TestBed.createComponent(AccountOwnershipInfo);
  fixture.componentRef.setInput('account', value);
  fixture.componentRef.setInput('currentUserId', currentUserId);
  fixture.detectChanges();
  return fixture.nativeElement;
}

function render(value: Account, currentUserId: number | null = CUSTOMER_ID): string {
  return renderElement(value, currentUserId).textContent ?? '';
}

/** The text next to a label in the facts list, e.g. value(root, 'Your ownership status'). */
function value(root: HTMLElement, label: string): string | undefined {
  const term = Array.from(root.querySelectorAll('dt')).find((dt) => dt.textContent?.trim() === label);
  return term?.nextElementSibling?.textContent?.trim();
}

describe('AccountOwnershipInfo', () => {
  it('shows an individual account the customer applied for', () => {
    const text = render(account());
    expect(text).toContain('Ownership Information');
    expect(text).toContain('Individual: owned by you only');
    expect(text).toContain('Accepted');
    expect(text).toContain('You applied for this account.');
    expect(text).not.toContain('Other owners');
  });

  it('shows a joint account the customer applied for', () => {
    const text = render(account({ type: 'JOINT' }));
    expect(text).toContain('Joint: shared with other owners');
    expect(text).toContain('You applied for this account.');
    expect(text).toContain("Other owners' details and invitation statuses are not shown");
  });

  it('shows a joint account the customer joined by invitation', () => {
    const text = render(
      account({ type: 'JOINT', ownership: { appliedByUserId: OTHER_CUSTOMER_ID, reviewedByUserId: null } }),
    );
    expect(text).toContain('You joined this account by accepting an invitation.');
  });

  it('does not guess how the customer became an owner when the signed-in user is unknown', () => {
    const text = render(account({ type: 'JOINT' }), null);
    expect(text).not.toContain('How you became an owner');
    expect(text).toContain('Joint: shared with other owners');
  });

  it('keeps ownership status separate from the account lifecycle status', () => {
    const root = renderElement(account({ status: 'PENDING' }));
    expect(value(root, 'Your ownership status')).toBe('Accepted');
    expect(root.querySelector('app-account-status-badge')).toBeNull();
    expect(root.textContent).toContain('It is separate from the account status');
  });

  it('never shows user or employee IDs', () => {
    const text = render(
      account({ type: 'JOINT', ownership: { appliedByUserId: OTHER_CUSTOMER_ID, reviewedByUserId: EMPLOYEE_ID } }),
    );
    expect(text).not.toContain(String(OTHER_CUSTOMER_ID));
    expect(text).not.toContain(String(EMPLOYEE_ID));
  });
});

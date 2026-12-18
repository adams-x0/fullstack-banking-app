import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import type { Account } from '../../../accounts/models/account.model';
import { CustomerQuickActions } from './customer-quick-actions';
import { summarizeAccounts, type DashboardAccounts } from '../../dashboard-accounts';

function account(changes: Partial<Account> = {}): Account {
  return {
    id: '1001',
    type: 'INDIVIDUAL',
    status: 'APPROVED',
    balanceCents: 0,
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    ownership: { appliedByUserId: 7, reviewedByUserId: 3 },
    ...changes,
  };
}

function setup(summary: DashboardAccounts) {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([
        { path: 'customer/accounts', children: [] },
        { path: 'customer/applications', children: [] },
        { path: 'customer/invitations', children: [] },
        { path: 'customer/transactions/deposit', children: [] },
        { path: 'customer/transactions/withdraw', children: [] },
        { path: 'customer/transactions/transfer', children: [] },
        { path: 'customer/applications/individual', children: [] },
        { path: 'customer/applications/joint', children: [] },
      ]),
    ],
  });
  const fixture = TestBed.createComponent(CustomerQuickActions);
  fixture.componentRef.setInput('summary', summary);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const labels = (selector: string) =>
    Array.from(root.querySelectorAll(selector), (el) => el.textContent.trim());
  const note = () => root.querySelector('#eligibility')?.textContent.trim();
  return { fixture, root, labels, note };
}

describe('CustomerQuickActions', () => {
  it('navigates to accounts, applications and invitations without sending transactions', async () => {
    const { fixture, root, labels, note } = setup(summarizeAccounts([]));
    expect(note()).toBe('You need an approved bank account to perform this operation.');
    expect(labels('button')).toEqual([
      'Deposit',
      'Withdraw',
      'Transfer',
      'Apply for an individual account',
      'Apply for a joint account',
    ]);
    const buttons = root.querySelectorAll('button');
    for (const button of buttons) {
      expect(button.getAttribute('aria-disabled')).toBe('true');
      button.click();
    }
    expect(TestBed.inject(Router).url).toBe('/');
    root.querySelector('a')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/customer/accounts');
    root.querySelector<HTMLAnchorElement>('a[href="/customer/applications"]')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/customer/applications');
    root.querySelector<HTMLAnchorElement>('a[href="/customer/invitations"]')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/customer/invitations');
    TestBed.inject(HttpTestingController).verify();
  });

  it.each(['INDIVIDUAL', 'JOINT'])(
    'allows %s applications independently during account failures',
    async (type) => {
      const { fixture, root } = setup({ state: 'error' });
      fixture.componentRef.setInput('availableApplications', [type]);
      fixture.detectChanges();
      const links = root.querySelectorAll<HTMLAnchorElement>('.actions a');
      expect(links).toHaveLength(1);
      links[0].click();
      await fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/customer/applications/' + type.toLowerCase());
      expect(root.querySelectorAll('button[aria-describedby="inactive"]')).toHaveLength(1);
      TestBed.inject(HttpTestingController).verify();
    },
  );

  it.each(['DEPOSIT', 'WITHDRAW', 'TRANSFER'])(
    'opens only %s for an approved joint account without selecting a source',
    async (action) => {
      const { fixture, root } = setup(
        summarizeAccounts([account({ type: 'JOINT', balanceCents: null })]),
      );
      fixture.componentRef.setInput('availableTransactions', [action]);
      fixture.detectChanges();
      const links = root.querySelectorAll<HTMLAnchorElement>('.actions a');
      expect(links).toHaveLength(1);
      links[0].click();
      await fixture.whenStable();
      expect(TestBed.inject(Router).url).toBe('/customer/transactions/' + action.toLowerCase());
      TestBed.inject(HttpTestingController).verify();
    },
  );

  it('makes all eight configured actions keyboard accessible', () => {
    const { fixture, root } = setup(summarizeAccounts([account()]));
    fixture.componentRef.setInput('availableApplications', ['INDIVIDUAL', 'JOINT']);
    fixture.componentRef.setInput('availableTransactions', ['DEPOSIT', 'WITHDRAW', 'TRANSFER']);
    fixture.detectChanges();
    const links = root.querySelectorAll<HTMLAnchorElement>('a[href]');
    expect(links).toHaveLength(8);
    for (const link of links) expect(link.tabIndex).toBe(0);
    expect(root.querySelector('button, #inactive, #transactions-unavailable')).toBeNull();
  });

  it('points restricted money actions at the eligibility message and applications at theirs', () => {
    const { root } = setup(summarizeAccounts([]));
    const describedBy = Array.from(root.querySelectorAll('button'), (b) =>
      b.getAttribute('aria-describedby'),
    );
    expect(describedBy).toEqual([
      'eligibility',
      'eligibility',
      'eligibility',
      'inactive',
      'inactive',
    ]);
  });

  it('keeps unfinished financial destinations disabled even when eligible', () => {
    const { root, fixture } = setup(summarizeAccounts([account()]));
    fixture.componentRef.setInput('availableTransactions', []);
    fixture.detectChanges();
    expect(root.querySelectorAll('.actions a')).toHaveLength(0);
    expect(root.querySelectorAll('[aria-describedby="transactions-unavailable"]')).toHaveLength(3);
    expect(root.querySelector('#transactions-unavailable')?.textContent).toContain('not available');
    fixture.componentRef.setInput('availableTransactions', ['DEPOSIT']);
    fixture.detectChanges();
    expect(root.querySelectorAll('.actions a')).toHaveLength(1);
    expect(root.querySelector('.actions a')?.getAttribute('href')).toBe(
      '/customer/transactions/deposit',
    );
  });

  it('links to the finished deposit and withdraw pages by default, but not to transfer yet', () => {
    const { root } = setup(summarizeAccounts([account()]));
    const hrefs = Array.from(root.querySelectorAll('.actions a'), (a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/customer/transactions/deposit', '/customer/transactions/withdraw']);
    expect(root.querySelectorAll('[aria-describedby="transactions-unavailable"]')).toHaveLength(1);
  });

  it('offers implemented deposit, withdraw and transfer links once one account is approved', async () => {
    const { fixture, root, labels, note } = setup(
      summarizeAccounts([account({ id: '1001', status: 'PENDING' }), account({ id: '1002' })]),
    );
    fixture.componentRef.setInput('availableTransactions', ['DEPOSIT', 'WITHDRAW', 'TRANSFER']);
    fixture.detectChanges();
    const hrefs = Array.from(root.querySelectorAll('.actions a'), (a) => a.getAttribute('href'));
    expect(hrefs).toEqual([
      '/customer/transactions/deposit',
      '/customer/transactions/withdraw',
      '/customer/transactions/transfer',
    ]);
    expect(labels('button')).toEqual([
      'Apply for an individual account',
      'Apply for a joint account',
    ]);
    expect(note()).toContain('The bank still checks every transaction');
    root.querySelector<HTMLAnchorElement>('.actions a')!.click();
    await fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/customer/transactions/deposit');
    TestBed.inject(HttpTestingController).verify();
  });

  it.each(['PENDING', 'DENIED', 'CANCELLED', 'UNKNOWN'] as const)(
    'keeps money actions disabled when the only account is %s',
    (status) => {
      const { root, note, fixture } = setup(summarizeAccounts([account({ status })]));
      fixture.componentRef.setInput('availableTransactions', ['DEPOSIT', 'WITHDRAW', 'TRANSFER']);
      fixture.detectChanges();
      expect(root.querySelectorAll('.actions a')).toHaveLength(0);
      expect(note()).toBe('You need an approved bank account to perform this operation.');
    },
  );

  it.each([
    ['loading', 'Please wait while account eligibility is verified.'],
    ['error', 'Account information is currently unavailable.'],
  ] as const)('keeps money actions disabled while the accounts are %s', (state, message) => {
    const { root, note } = setup({ state });
    expect(root.querySelectorAll('.actions a')).toHaveLength(0);
    expect(root.querySelectorAll('button[aria-disabled=true]')).toHaveLength(5);
    expect(note()).toBe(message);
  });
});

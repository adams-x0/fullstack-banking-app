import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CUSTOMER_DESTINATIONS } from '../../../../core/constants/customer-destinations';
import { FINANCIAL_ACTIONS } from '../../models/account-action.model';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, throwError, type Observable, of } from 'rxjs';
import { ApiError } from '../../../../core/models/api-error.model';
import { dashboardLayoutRoutes } from '../../../../layouts/dashboard-layout/dashboard-layout.routes';
import type { Account } from '../../models/account.model';
import { AccountService } from '../../services/account.service';
import { AccountList } from './account-list';
import { SessionService } from '../../../../core/services/session.service';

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

describe('AccountList', () => {
  /** Each call to getAccounts() returns the next pending response; the test decides what it answers. */
  let responses: Subject<Account[]>[];
  let getAccounts: ReturnType<typeof vi.fn<() => Observable<Account[]>>>;

  function setup() {
    responses = [];
    getAccounts = vi.fn(() => {
      const response = new Subject<Account[]>();
      responses.push(response);
      return response;
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: CUSTOMER_DESTINATIONS,
          useValue: { applications: [], transactions: FINANCIAL_ACTIONS },
        },
        { provide: AccountService, useValue: { getAccounts } },
      ],
    });
    // The view tests mock verification. The BANK-70 integration spec exercises /me.
    vi.spyOn(TestBed.inject(SessionService), 'verifyCustomerForAccountRefresh').mockReturnValue(
      of(void 0),
    );
    const fixture = TestBed.createComponent(AccountList);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const answer = (accounts: Account[]) => {
      responses.at(-1)!.next(accounts);
      responses.at(-1)!.complete();
      fixture.detectChanges();
    };
    const items = () => Array.from(root.querySelectorAll<HTMLElement>('.account-item'));
    const links = (item: HTMLElement) =>
      Array.from(item.querySelectorAll('a')).map((link) => link.textContent?.trim());
    return { fixture, root, answer, items, links };
  }

  it('shows a loading indicator while the accounts load', () => {
    const { root } = setup();
    expect(root.querySelector('app-loading-spinner')?.textContent).toContain('Loading your accounts');
    expect(root.querySelector('app-empty-state')).toBeNull();
  });

  it('shows individual and joint accounts with their IDs, balances, and statuses', () => {
    const { answer, items } = setup();
    answer([account(), account({ id: '1002', type: 'JOINT', balanceCents: 500000 })]);

    const [individual, joint] = items();
    expect(individual.textContent).toContain('Individual account');
    expect(individual.textContent).toContain('Account 1001');
    expect(individual.textContent).toContain('$7,500.00');
    expect(individual.querySelector('app-account-status-badge')?.textContent).toContain('Approved');
    expect(individual.textContent).not.toContain('Shared balance');

    expect(joint.textContent).toContain('Joint account');
    expect(joint.textContent).toContain('$5,000.00');
    expect(joint.textContent).toContain('Shared balance');
  });

  it('shows a confirmed zero balance and never shows a missing balance as zero', () => {
    const { answer, items } = setup();
    answer([account({ balanceCents: 0 }), account({ id: '1002', balanceCents: null })]);
    expect(items()[0].textContent).toContain('$0.00');
    expect(items()[1].textContent).toContain('Balance unavailable');
    expect(items()[1].textContent).not.toContain('$0.00');
  });

  it('shows every lifecycle status, and UNKNOWN safely', () => {
    const { answer, items } = setup();
    const statuses = ['APPROVED', 'PENDING', 'DENIED', 'CANCELLED', 'UNKNOWN'] as const;
    answer(statuses.map((status, i) => account({ id: String(1001 + i), status })));
    const labels = items().map((item) =>
      item.querySelector('app-account-status-badge')?.textContent?.trim(),
    );
    expect(labels).toEqual(['Approved', 'Pending', 'Denied', 'Cancelled', 'Unknown status']);
  });

  it('offers financial shortcuts with the account ID only for approved accounts', () => {
    const { answer, items, links } = setup();
    answer([account(), account({ id: '1002', status: 'PENDING' }), account({ id: '1003', status: 'UNKNOWN' })]);
    const [approved, pending, unknown] = items();

    expect(links(approved)).toEqual(['View Details', 'Deposit', 'Withdraw', 'Transfer']);
    const hrefs = Array.from(approved.querySelectorAll('a')).map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual([
      '/customer/accounts/1001',
      '/customer/transactions/deposit?accountId=1001',
      '/customer/transactions/withdraw?accountId=1001',
      '/customer/transactions/transfer?accountId=1001',
    ]);

    expect(links(pending)).toEqual(['View Details']);
    expect(pending.textContent).toContain(
      'Financial operations are unavailable until this account is approved.',
    );
    expect(links(unknown)).toEqual(['View Details']);
    expect(unknown.textContent).toContain('Account eligibility could not be verified.');
    expect(approved.querySelector('.unavailable-note')).toBeNull();
  });

  it('links to tracking without advertising an unavailable form', () => {
    const { root } = setup();
    const apply = Array.from(root.querySelectorAll('a')).find((link) =>
      link.textContent?.includes('Track applications'),
    );
    expect(apply?.getAttribute('href')).toBe('/customer/applications');
  });

  it('shows the empty state with an application action when there are no accounts', async () => {
    const { answer, root } = setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    answer([]);

    const empty = root.querySelector('app-empty-state')!;
    expect(empty.textContent).toContain('No Bank Accounts');
    empty.querySelector('button')!.click();
    expect(navigate).toHaveBeenCalledWith('/customer/applications');
  });

  it('shows an error, not an empty list, when loading fails, and can try again', () => {
    const { fixture, root, answer, items } = setup();
    responses[0].error(new ApiError(0, 'UNKNOWN_ERROR', 'Check your connection.'));
    fixture.detectChanges();

    expect(root.querySelector('app-error-message')?.textContent).toContain('Check your connection.');
    expect(root.querySelector('app-empty-state')).toBeNull();
    expect(items()).toEqual([]);

    root.querySelector<HTMLButtonElement>('.retry')!.click();
    fixture.detectChanges();
    expect(getAccounts).toHaveBeenCalledTimes(2);
    answer([account()]);
    expect(items().length).toBe(1);
    expect(root.querySelector('app-error-message')).toBeNull();
  });

  it('clears the previous accounts when a refresh fails', () => {
    const { fixture, root, answer, items } = setup();
    answer([account()]);
    root.querySelector<HTMLButtonElement>('.refresh')!.click();
    fixture.detectChanges();
    responses[1].error(new ApiError(500, 'DATABASE_ERROR', 'Server problem.'));
    fixture.detectChanges();
    expect(items()).toEqual([]);
    expect(root.querySelector('app-error-message')).not.toBeNull();
  });

  it('hides old account data while refreshing and ignores duplicate refreshes', () => {
    const { fixture, root, answer, items } = setup();
    answer([account()]);
    const refresh = root.querySelector<HTMLButtonElement>('.refresh')!;

    refresh.click();
    fixture.componentInstance.refresh();
    fixture.componentInstance.refresh();
    fixture.detectChanges();
    expect(getAccounts).toHaveBeenCalledTimes(2);
    expect(refresh.disabled).toBe(true);
    expect(refresh.textContent?.trim()).toBe('Refreshing…');
    expect(items()).toHaveLength(0);
    expect(root.querySelector('app-loading-spinner')?.textContent).toContain('Refreshing');

    answer([account({ balanceCents: 1 })]);
    expect(refresh.disabled).toBe(false);
    expect(items()[0].textContent).toContain('$0.01');
  });

  it('shows an error if the response was dropped because the user changed', () => {
    const { fixture, root } = setup();
    responses[0].complete();
    fixture.detectChanges();
    expect(root.querySelector('app-error-message')?.textContent).toContain('Your session changed');
  });

  it('reuses the shared account card and status badge', () => {
    const { answer, root } = setup();
    answer([account()]);
    expect(root.querySelector('app-account-card app-account-status-badge')).not.toBeNull();
  });

  it('stops the request when the page closes', () => {
    const { fixture } = setup();
    fixture.destroy();
    expect(responses[0].observed).toBe(false);
  });

  it('shows a safe message for unexpected errors', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AccountService, useValue: { getAccounts: () => throwError(() => new Error('raw')) } },
      ],
    });
    const fixture = TestBed.createComponent(AccountList);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Your accounts could not be loaded.');
    expect(fixture.nativeElement.textContent).not.toContain('raw');
  });
});

describe('customer account routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(dashboardLayoutRoutes),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
  });

  it('shows the account list at /customer/accounts', async () => {
    // The dashboard renders its account list only for a signed-in user.
    TestBed.inject(SessionService).setUser({
      userId: 1,
      username: 'test-customer',
      role: 'CUSTOMER',
    });
    const harness = await RouterTestingHarness.create('/customer/accounts');
    expect(harness.routeNativeElement?.querySelector('main app-account-list h1')?.textContent).toBe(
      'My Bank Accounts',
    );
    TestBed.inject(HttpTestingController).expectOne('/api/accounts').flush([]);
  });

  it('keeps the administrator accounts page separate', async () => {
    TestBed.inject(SessionService).setUser({
      userId: 2,
      username: 'test-admin',
      role: 'ADMIN',
    });
    const harness = await RouterTestingHarness.create('/admin/accounts');
    expect(harness.routeNativeElement?.querySelector('app-account-list')).toBeNull();
    TestBed.inject(HttpTestingController).expectNone('/api/accounts');
  });
});

describe('AccountList search and filters', () => {
  let responses: Subject<Account[]>[];
  let getAccounts: ReturnType<typeof vi.fn<() => Observable<Account[]>>>;

  /** The example account collection from the BANK-45 ticket. */
  const ACCOUNTS: Account[] = [
    account({ id: '10001', type: 'INDIVIDUAL', status: 'APPROVED', balanceCents: 750000 }),
    account({ id: '10002', type: 'JOINT', status: 'APPROVED', balanceCents: 500000 }),
    account({ id: '10003', type: 'INDIVIDUAL', status: 'PENDING', balanceCents: 0 }),
    account({ id: '20001', type: 'JOINT', status: 'DENIED', balanceCents: 0 }),
    account({ id: '20002', type: 'INDIVIDUAL', status: 'CANCELLED', balanceCents: 0 }),
  ];

  function setup() {
    responses = [];
    getAccounts = vi.fn(() => {
      const response = new Subject<Account[]>();
      responses.push(response);
      return response;
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CUSTOMER_DESTINATIONS, useValue: { applications: [], transactions: FINANCIAL_ACTIONS } },
        { provide: AccountService, useValue: { getAccounts } },
      ],
    });
    // These view tests control account responses directly. Session verification
    // against the real HTTP chain is covered by the BANK-70 integration test.
    vi.spyOn(TestBed.inject(SessionService), 'verifyCustomerForAccountRefresh')
      .mockReturnValue(of(void 0));
    const fixture = TestBed.createComponent(AccountList);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const answer = (accounts: Account[]) => {
      responses.at(-1)!.next(accounts);
      responses.at(-1)!.complete();
      fixture.detectChanges();
    };
    const shownIds = () =>
      Array.from(root.querySelectorAll('.account-item app-account-card p')).map((p) =>
        p.textContent?.replace('Account', '').trim(),
      );
    const search = (value: string) => {
      const input = root.querySelector<HTMLInputElement>('app-account-filters input.search')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const choose = (selector: 'select.type' | 'select.status', value: string) => {
      const select = root.querySelector<HTMLSelectElement>(`app-account-filters ${selector}`)!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    const count = () => root.querySelector('.result-count')?.textContent;
    return { fixture, root, answer, shownIds, search, choose, count };
  }

  it('shows every account and the full count before any filter is used', () => {
    const { answer, shownIds, count } = setup();
    answer(ACCOUNTS);
    expect(shownIds()).toEqual(['10001', '10002', '10003', '20001', '20002']);
    expect(count()).toBe('Showing 5 of 5 accounts');
  });

  it('narrows the list with search, type, and status together, without calling the API again', () => {
    const { answer, shownIds, search, choose, count } = setup();
    answer(ACCOUNTS);

    search('100');
    expect(shownIds()).toEqual(['10001', '10002', '10003']);
    choose('select.type', 'JOINT');
    choose('select.status', 'APPROVED');
    expect(shownIds()).toEqual(['10002']);
    expect(count()).toBe('Showing 1 of 5 accounts');
    expect(getAccounts).toHaveBeenCalledTimes(1);
  });

  it('keeps financial actions only on approved accounts in filtered results', () => {
    const { root, answer, search } = setup();
    answer(ACCOUNTS);
    search('1000');
    const [approved, , pending] = Array.from(root.querySelectorAll('.account-item'));
    expect(approved.textContent).toContain('Deposit');
    expect(pending.textContent).not.toContain('Deposit');
    expect(pending.textContent).toContain('unavailable until this account is approved');
  });

  it('checks each account on its own: one approved account does not unlock the others', () => {
    const { root, answer } = setup();
    answer(ACCOUNTS);
    const withDeposit = Array.from(root.querySelectorAll('.account-item'))
      .filter((item) => item.textContent?.includes('Deposit'))
      .map((item) => item.querySelector('app-account-card p')?.textContent?.trim());
    expect(withDeposit).toEqual(['Account 10001', 'Account 10002']);
  });

  it('shows "No Matching Accounts", not "No Bank Accounts", and Reset Filters brings every account back', () => {
    const { root, answer, search, shownIds, fixture } = setup();
    answer(ACCOUNTS);
    search('999');

    const empty = root.querySelector('app-empty-state')!;
    expect(empty.textContent).toContain('No Matching Accounts');
    expect(empty.textContent).not.toContain('No Bank Accounts');
    expect(root.querySelector('.result-count')?.textContent).toBe('Showing 0 of 5 accounts');

    empty.querySelector('button')!.click();
    fixture.detectChanges();
    expect(shownIds()).toHaveLength(5);
    expect(root.querySelector('app-empty-state')).toBeNull();
    expect(root.querySelector<HTMLInputElement>('input.search')!.value).toBe('');
  });

  it('hides the filters when the customer has no accounts at all', () => {
    const { root, answer } = setup();
    answer([]);
    expect(root.querySelector('app-account-filters')).toBeNull();
    expect(root.querySelector('app-empty-state')?.textContent).toContain('No Bank Accounts');
  });

  it('shows a loading error, not "No Matching Accounts", when loading fails', () => {
    const { fixture, root } = setup();
    responses[0].error(new ApiError(500, 'DATABASE_ERROR', 'Server problem.'));
    fixture.detectChanges();
    expect(root.querySelector('app-error-message')).not.toBeNull();
    expect(root.textContent).not.toContain('No Matching Accounts');
    expect(root.querySelector('app-account-filters')).toBeNull();
  });

  it('keeps the filters and applies them to the refreshed accounts', () => {
    const { root, answer, choose, shownIds, fixture } = setup();
    answer(ACCOUNTS);
    choose('select.type', 'JOINT');
    expect(shownIds()).toEqual(['10002', '20001']);

    root.querySelector<HTMLButtonElement>('.refresh')!.click();
    fixture.detectChanges();
    answer([...ACCOUNTS, account({ id: '30001', type: 'JOINT', status: 'PENDING' })]);
    expect(shownIds()).toEqual(['10002', '20001', '30001']);
    expect(root.querySelector<HTMLSelectElement>('select.type')!.value).toBe('JOINT');
    expect(root.querySelector('.result-count')?.textContent).toBe('Showing 3 of 6 accounts');
  });

  it('keeps the filters after a failed refresh and applies them when Try again succeeds', () => {
    const { root, answer, choose, shownIds, fixture } = setup();
    answer(ACCOUNTS);
    choose('select.status', 'DENIED');

    root.querySelector<HTMLButtonElement>('.refresh')!.click();
    fixture.detectChanges();
    responses[1].error(new ApiError(0, 'UNKNOWN_ERROR', 'Check your connection.'));
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.retry')!.click();
    fixture.detectChanges();
    answer(ACCOUNTS);
    expect(shownIds()).toEqual(['20001']);
  });

  it('never stores account IDs or search text in browser storage', () => {
    const local = vi.spyOn(Storage.prototype, 'setItem');
    const { answer, search, choose } = setup();
    answer(ACCOUNTS);
    search('10001');
    choose('select.type', 'INDIVIDUAL');
    expect(local).not.toHaveBeenCalled();
    local.mockRestore();
  });
});

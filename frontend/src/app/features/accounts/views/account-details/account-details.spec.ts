import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { CUSTOMER_DESTINATIONS } from '../../../../core/constants/customer-destinations';
import { FINANCIAL_ACTIONS } from '../../models/account-action.model';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject, throwError, type Observable } from 'rxjs';
import { errorInterceptor } from '../../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../../core/models/api-error.model';
import { SessionService } from '../../../../core/services/session.service';
import { dashboardLayoutRoutes } from '../../../../layouts/dashboard-layout/dashboard-layout.routes';
import type { Account } from '../../models/account.model';
import { AccountService } from '../../services/account.service';
import { AccountDetails, formatDate } from './account-details';

const CUSTOMER_ID = 7;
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

describe('AccountDetails', () => {
  /** Each call to getAccountById() returns the next pending response; the test decides what it answers. */
  let responses: Subject<Account>[];
  let getAccountById: ReturnType<typeof vi.fn<(id: string) => Observable<Account>>>;

  async function setup(url = '/customer/accounts/1001') {
    responses = [];
    getAccountById = vi.fn(() => {
      const response = new Subject<Account>();
      responses.push(response);
      return response;
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: CUSTOMER_DESTINATIONS, useValue: { applications: [], transactions: FINANCIAL_ACTIONS } },
        provideRouter([{ path: 'customer/accounts/:id', component: AccountDetails }]),
        { provide: AccountService, useValue: { getAccountById } },
        { provide: SessionService, useValue: { user: signal({ userId: CUSTOMER_ID }), verifyCustomerForAccountRefresh: () => of(undefined) } },
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    const root = harness.routeNativeElement!;
    const answer = (value: Account) => {
      responses.at(-1)!.next(value);
      responses.at(-1)!.complete();
      harness.detectChanges();
    };
    const fail = (error: unknown) => {
      responses.at(-1)!.error(error);
      harness.detectChanges();
    };
    const actionLinks = () =>
      Array.from(root.querySelectorAll<HTMLAnchorElement>('.actions a')).map((link) => ({
        text: link.textContent?.trim(),
        href: link.getAttribute('href'),
      }));
    return { harness, root, answer, fail, actionLinks };
  }

  it('loads the account whose ID is in the URL and shows a loading indicator meanwhile', async () => {
    const { root } = await setup();
    expect(getAccountById).toHaveBeenCalledWith('1001');
    expect(root.querySelector('app-loading-spinner')?.textContent).toContain('Loading account details');
    expect(root.querySelector('app-account-card')).toBeNull();
  });

  it('shows an individual account with its ID, balance, status, and dates', async () => {
    const { root, answer } = await setup();
    answer(account());

    const card = root.querySelector('app-account-card')!;
    expect(card.textContent).toContain('Individual account');
    expect(card.textContent).toContain('Account 1001');
    expect(card.textContent).toContain('$7,500.00');
    expect(card.querySelector('app-account-status-badge')?.textContent).toContain('Approved');
    expect(root.textContent).toContain('Dec 1, 2026');
    expect(root.textContent).toContain('Dec 2, 2026');
    expect(root.textContent).not.toContain('Shared account balance');
    expect(root.querySelector('app-account-ownership')?.textContent).toContain('Individual');
  });

  it('marks a joint account balance as shared', async () => {
    const { root, answer } = await setup();
    answer(account({ type: 'JOINT', balanceCents: 500000 }));
    expect(root.querySelector('app-account-card')?.textContent).toContain('Joint account');
    expect(root.textContent).toContain('$5,000.00');
    expect(root.textContent).toContain('Shared account balance');
    expect(root.querySelector('app-account-ownership')?.textContent).toContain('Joint');
  });

  it('shows a confirmed zero balance', async () => {
    const { root, answer } = await setup();
    answer(account({ balanceCents: 0 }));
    expect(root.textContent).toContain('$0.00');
  });

  it('never shows a missing balance as zero', async () => {
    const { root, answer } = await setup();
    answer(account({ balanceCents: null }));
    expect(root.textContent).toContain('Balance unavailable');
    expect(root.textContent).not.toContain('$0.00');
  });

  it('shows a pending account as not reviewed yet', async () => {
    const { root, answer } = await setup();
    answer(account({ status: 'PENDING', reviewedAt: null, ownership: { appliedByUserId: CUSTOMER_ID, reviewedByUserId: null } }));
    expect(root.querySelector('app-account-status-badge')?.textContent).toContain('Pending');
    expect(root.textContent).toContain('Not reviewed yet');
  });

  it('never shows the reviewing employee ID', async () => {
    const { root, answer } = await setup();
    answer(account());
    expect(root.textContent).not.toContain(String(EMPLOYEE_ID));
  });

  it('offers deposit, withdraw, and transfer with the account ID for an approved account', async () => {
    const { answer, actionLinks } = await setup();
    answer(account());
    expect(actionLinks()).toEqual([
      { text: 'Deposit', href: '/customer/transactions/deposit?accountId=1001' },
      { text: 'Withdraw', href: '/customer/transactions/withdraw?accountId=1001' },
      { text: 'Transfer', href: '/customer/transactions/transfer?accountId=1001' },
    ]);
  });

  it.each([
    ['PENDING', 'Financial operations are unavailable until this account is approved.'],
    ['DENIED', 'Financial operations are unavailable because this account application was denied.'],
    ['CANCELLED', 'Financial operations are unavailable because this account has been cancelled.'],
    ['UNKNOWN', 'Account eligibility could not be verified.'],
  ] as const)('offers no financial actions for a %s account and says why', async (status, reason) => {
    const { root, answer, actionLinks } = await setup();
    answer(account({ status }));
    expect(actionLinks()).toEqual([]);
    expect(root.querySelector('.unavailable-note')?.textContent?.trim()).toBe(reason);
  });

  it('shows no restriction message for an approved account, even with a zero balance', async () => {
    const { root, answer, actionLinks } = await setup();
    answer(account({ balanceCents: 0 }));
    expect(actionLinks()).toHaveLength(3);
    expect(root.querySelector('.unavailable-note')).toBeNull();
  });

  it('shows UNKNOWN status safely', async () => {
    const { root, answer } = await setup();
    answer(account({ status: 'UNKNOWN' }));
    expect(root.querySelector('app-account-status-badge')?.textContent).toContain('Unknown status');
  });

  it('links back to My Accounts', async () => {
    const { root } = await setup();
    const back = root.querySelector('.back-link');
    expect(back?.textContent).toContain('Back to My Accounts');
    expect(back?.getAttribute('href')).toBe('/customer/accounts');
  });

  it('shows "Account Unavailable" for 404 without saying whether the account exists', async () => {
    const { root, fail } = await setup();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fail(new ApiError(404, 'NOT_FOUND', 'Account not found.'));

    const empty = root.querySelector('app-empty-state')!;
    expect(empty.textContent).toContain('Account Unavailable');
    expect(empty.textContent).toContain('could not be found or is unavailable');
    expect(root.querySelector('app-account-card')).toBeNull();
    empty.querySelector('button')!.click();
    expect(navigate).toHaveBeenCalledWith('/customer/accounts');
  });

  it('shows "Invalid Account Link" for an invalid ID', async () => {
    const { root, fail } = await setup('/customer/accounts/abc');
    expect(getAccountById).toHaveBeenCalledWith('abc');
    fail(new ApiError(400, 'BAD_REQUEST', 'A valid account ID is required.'));
    expect(root.querySelector('app-empty-state')?.textContent).toContain('Invalid Account Link');
  });

  it('shows network and server errors with a working Try again button', async () => {
    const { harness, root, answer, fail } = await setup();
    fail(new ApiError(0, 'UNKNOWN_ERROR', 'Check your connection.'));
    expect(root.querySelector('app-error-message')?.textContent).toContain('Check your connection.');

    root.querySelector<HTMLButtonElement>('.retry')!.click();
    harness.detectChanges();
    expect(getAccountById).toHaveBeenCalledTimes(2);
    answer(account());
    expect(root.querySelector('app-error-message')).toBeNull();
    expect(root.querySelector('app-account-card')).not.toBeNull();
  });

  it('refreshes, removes old details while refreshing, and ignores duplicate refreshes', async () => {
    const { harness, root, answer } = await setup();
    answer(account());
    const refresh = root.querySelector<HTMLButtonElement>('.refresh')!;

    refresh.click();
    refresh.click();
    harness.detectChanges();
    expect(getAccountById).toHaveBeenCalledTimes(2);
    expect(refresh.disabled).toBe(true);
    expect(refresh.textContent?.trim()).toBe('Refreshing…');
    expect(root.querySelector('.details')).toBeNull();
    expect(root.querySelector('app-loading-spinner')?.textContent).toContain('Loading account details');

    answer(account({ balanceCents: 1 }));
    expect(refresh.disabled).toBe(false);
    expect(root.textContent).toContain('$0.01');
  });

  it('clears the old details when a refresh fails', async () => {
    const { harness, root, answer, fail } = await setup();
    answer(account());
    root.querySelector<HTMLButtonElement>('.refresh')!.click();
    harness.detectChanges();
    fail(new ApiError(500, 'DATABASE_ERROR', 'Server problem.'));
    expect(root.querySelector('app-account-card')).toBeNull();
    expect(root.querySelector('app-error-message')?.textContent).toContain('Server problem.');
  });

  it('loads the new account when the ID in the URL changes, without showing the old one', async () => {
    const { harness, root, answer } = await setup();
    answer(account());
    expect(root.textContent).toContain('Account 1001');

    await harness.navigateByUrl('/customer/accounts/1002');
    expect(getAccountById).toHaveBeenLastCalledWith('1002');
    expect(root.textContent).not.toContain('Account 1001');
    expect(root.querySelector('app-loading-spinner')?.textContent).toContain('Loading account details');

    answer(account({ id: '1002' }));
    expect(root.textContent).toContain('Account 1002');
  });

  it('ignores a slow response for the previous account', async () => {
    const { harness, root, answer } = await setup();
    await harness.navigateByUrl('/customer/accounts/1002');
    expect(responses[0].observed).toBe(false);

    answer(account({ id: '1002' }));
    responses[0].next(account({ id: '1001' }));
    harness.detectChanges();
    expect(root.textContent).toContain('Account 1002');
    expect(root.textContent).not.toContain('Account 1001');
  });

  it('shows an error if the response was dropped because the user changed', async () => {
    const { harness, root } = await setup();
    responses[0].complete();
    harness.detectChanges();
    expect(root.querySelector('app-error-message')?.textContent).toContain('Your session changed');
  });

  it('stops the request when the page closes', async () => {
    const { harness } = await setup();
    harness.fixture.destroy();
    expect(responses[0].observed).toBe(false);
  });

  it('shows a safe message for unexpected errors', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'customer/accounts/:id', component: AccountDetails }]),
        { provide: AccountService, useValue: { getAccountById: () => throwError(() => new Error('raw')) } },
        { provide: SessionService, useValue: { user: signal(null) } },
      ],
    });
    const harness = await RouterTestingHarness.create('/customer/accounts/1001');
    expect(harness.routeNativeElement?.textContent).toContain('This account could not be loaded.');
    expect(harness.routeNativeElement?.textContent).not.toContain('raw');
  });

  it('formats dates and never shows an invalid date', () => {
    expect(formatDate('2026-12-01T12:00:00Z')).toBe('Dec 1, 2026');
    expect(formatDate('not a date')).toBe('Not available');
    expect(formatDate(null)).toBe('Not available');
  });
});

describe('customer account details route', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(dashboardLayoutRoutes),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    // Most tests in this group open customer-only account routes.
    TestBed.inject(SessionService).setUser({
      userId: 7,
      username: 'test-customer',
      role: 'CUSTOMER',
    });
  });

  const response = {
    accountId: 1001,
    accountType: 'JOINT',
    balance: 5000,
    status: 'APPROVED',
    appliedAt: '2026-12-01T12:00:00Z',
    reviewedAt: '2026-12-02T12:00:00Z',
    appliedBy: 7,
    reviewedBy: 3,
  };

  it('shows the account at /customer/accounts/:id from GET /api/accounts/{id}', async () => {
    const harness = await RouterTestingHarness.create('/customer/accounts/1001');
    TestBed.inject(HttpTestingController).expectOne('/api/accounts/1001').flush(response);
    harness.detectChanges();
    const page = harness.routeNativeElement?.querySelector('main app-account-details');
    expect(page?.querySelector('h1')?.textContent).toBe('Account Details');
    expect(page?.textContent).toContain('Account 1001');
    expect(page?.textContent).toContain('$5,000.00');
  });

  it('turns a backend 404 into "Account Unavailable"', async () => {
    const harness = await RouterTestingHarness.create('/customer/accounts/1001');
    TestBed.inject(HttpTestingController)
      .expectOne('/api/accounts/1001')
      .flush({ code: 'NOT_FOUND', message: 'Account not found.' }, { status: 404, statusText: 'Not Found' });
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Account Unavailable');
  });

  it('never sends a request for an invalid account ID', async () => {
    const harness = await RouterTestingHarness.create('/customer/accounts/12abc');
    TestBed.inject(HttpTestingController).expectNone(() => true);
    expect(harness.routeNativeElement?.textContent).toContain('Invalid Account Link');
  });

  it('cancels the previous request when moving to another account', async () => {
    const harness = await RouterTestingHarness.create('/customer/accounts/1001');
    const http = TestBed.inject(HttpTestingController);
    const first = http.expectOne('/api/accounts/1001');
    await harness.navigateByUrl('/customer/accounts/1002');
    expect(first.cancelled).toBe(true);
    http.expectOne('/api/accounts/1002').flush({ ...response, accountId: 1002 });
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Account 1002');
  });

  it('keeps the administrator account page separate', async () => {
    TestBed.inject(SessionService).setUser({
      userId: 8,
      username: 'test-admin',
      role: 'ADMIN',
    });
    const harness = await RouterTestingHarness.create('/admin/accounts/1001');
    expect(harness.routeNativeElement?.querySelector('app-account-details')).toBeNull();
    TestBed.inject(HttpTestingController).expectNone('/api/accounts/1001');
  });
});

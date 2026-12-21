import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { CsrfTokenService } from '../../core/services/csrf-token.service';
import { SESSION_CHANGED_KEY } from '../../core/services/session-change';
import { AccountService } from '../accounts/services/account.service';
import { routes } from '../../app.routes';
import { customerIdentityInterceptor } from '../../core/interceptors/customer-identity.interceptor';
import { csrfInterceptor } from '../../core/interceptors/csrf.interceptor';
import { errorInterceptor } from '../../core/interceptors/error.interceptor';
import type { SessionUser } from '../../core/models/session-user.model';
import { SessionService } from '../../core/services/session.service';
import type { AccountResponse } from '../accounts/models/account-response.model';

const ACCOUNTS_PAGE = '/customer/accounts';
const ACCOUNTS_API = '/api/accounts';
const CURRENT_USER_API = '/api/auth/me';
const CSRF_API = '/api/auth/csrf';

const customerX: SessionUser = { userId: 7, username: 'customerX', role: 'CUSTOMER' };
const customerY: SessionUser = { userId: 8, username: 'customerY', role: 'CUSTOMER' };

const accountX: AccountResponse = {
  accountId: 41,
  accountType: 'INDIVIDUAL',
  status: 'APPROVED',
  balance: 100,
  appliedBy: customerX.userId,
  appliedAt: '2026-12-20T12:00:00Z',
  reviewedBy: 12,
  reviewedAt: '2026-12-20T13:00:00Z',
};

const accountY: AccountResponse = {
  ...accountX,
  accountId: 82,
  appliedBy: customerY.userId,
  balance: 250,
};

describe('BANK-70 account refresh after a session change', () => {
  let http: HttpTestingController;
  let session: SessionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([errorInterceptor, customerIdentityInterceptor, csrfInterceptor])),
        // Route every request to the test backend instead of the running app.
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
  });

  afterEach(() => {
    session.clear();
    http.verify();
  });

  it('verifies the active customer before showing refreshed accounts', async () => {
    // Tab 1 already knows Customer X. Seed that local state without signing in.
    session.setUser(customerX);
    const harness = await RouterTestingHarness.create(ACCOUNTS_PAGE);

    const headerText = () =>
      harness.routeNativeElement?.querySelector('app-header')?.textContent ?? '';
    const accountCards = () =>
      harness.routeNativeElement?.querySelector('app-account-list')?.textContent ?? '';
    const readAccounts = () => http.expectOne({ method: 'GET', url: ACCOUNTS_API });

    const initialRead = readAccounts();
    expect(initialRead.request.headers.get('X-Expected-User-Id')).toBe('7');
    initialRead.flush([accountX]);
    harness.detectChanges();

    expect(headerText()).toContain('customerX');
    expect(accountCards()).toContain('Account 41');

    // Tab 2 has switched the shared server session to Customer Y. Keep X in
    // the local SessionService to represent Tab 1 before it learns about it.
    harness
      .routeNativeElement!.querySelector<HTMLButtonElement>('app-account-list button.refresh')!
      .click();
    harness.detectChanges();

    // Refresh must verify identity before starting a fresh account read.
    // Leave /me unanswered so we can inspect the view during verification.
    const verification = http.expectOne({ method: 'GET', url: CURRENT_USER_API });
    http.expectNone(ACCOUNTS_API);
    expect(accountCards()).not.toContain('Account 41');
    expect(accountCards()).not.toContain('Account 82');

    verification.flush(customerY);

    // CSRF is obtained lazily before the next write.
    http.expectNone(CSRF_API);
    await harness.fixture.whenStable();
    harness.detectChanges();

    const refreshedRead = readAccounts();
    expect(refreshedRead.request.headers.get('X-Expected-User-Id')).toBe('8');
    refreshedRead.flush([accountY]);
    harness.detectChanges();

    // The refreshed accounts must appear together with the verified identity.
    expect(headerText()).toContain('customerY');
    expect(headerText()).not.toContain('customerX');
    expect(accountCards()).toContain('Account 82');
    expect(accountCards()).not.toContain('Account 41');
  });


  const conflict = { code: 'SESSION_CHANGED', message: 'Changed', fieldErrors: {} };
  const denied = { status: 409, statusText: 'Conflict' };
  const invites = ACCOUNTS_API + '/invitations';

  it('announces login and confirmed logout without storing the identity in the marker', async () => {
    localStorage.removeItem(SESSION_CHANGED_KEY);
    session.loginHelper(customerX);
    const marker = localStorage.getItem(SESSION_CHANGED_KEY);
    expect(marker).toBeTruthy();
    expect(marker).not.toContain(customerX.username);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const done = session.logout();
    http.expectOne(CSRF_API).flush({ headerName: 'X-CSRF-TOKEN', token: 'login' });
    http.expectOne('/api/auth/logout').flush(null, { status: 204, statusText: 'No Content' });
    await done;
    expect(localStorage.getItem(SESSION_CHANGED_KEY)).not.toBe(marker);
    localStorage.removeItem(SESSION_CHANGED_KEY);
  });

  it('invalidates the whole dashboard on mismatch and shares recovery with guards', async () => {
    session.setUser(customerX);
    const harness = await RouterTestingHarness.create('/customer/dashboard');
    const list = http.expectOne(ACCOUNTS_API);
    const invitations = http.expectOne(invites);
    expect(invitations.request.headers.get('X-Expected-User-Id')).toBe('7');
    list.flush(conflict, denied);
    expect(session.user()).toBeNull();
    session.getUser().subscribe();
    if (!invitations.cancelled) invitations.flush(conflict, denied);
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).not.toContain('customerX');
    http.expectOne(CURRENT_USER_API).flush(customerY);
    harness.detectChanges();
    const updated = http.expectOne(ACCOUNTS_API);
    expect(updated.request.headers.get('X-Expected-User-Id')).toBe('8');
    updated.flush([accountY]);
    http.expectOne(invites).flush([]);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('customerY');
    expect(harness.routeNativeElement?.textContent).not.toContain('customerX');
  });

  it('recovers from a switch between verification and detail read without repeating the stale ID', async () => {
    session.setUser(customerX);
    const harness = await RouterTestingHarness.create(ACCOUNTS_PAGE + '/41');
    const detail = ACCOUNTS_API + '/41';
    http.expectOne(detail).flush(accountX);
    harness.detectChanges();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button.refresh')!.click();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('.details')).toBeNull();
    http.expectNone(detail);
    http.expectOne(CURRENT_USER_API).flush(customerX);
    http.expectOne(detail).flush(conflict, denied);
    harness.detectChanges();
    http.expectOne(CURRENT_USER_API).flush(customerY);
    harness.detectChanges();
    const read = http.expectOne(detail);
    expect(read.request.headers.get('X-Expected-User-Id')).toBe('8');
    read.flush({}, { status: 404, statusText: 'Not Found' });
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Account Unavailable');
  });

  it.each([0, 503])('hides capabilities during verification, fails closed on %i and retries', async status => {
    session.setUser(customerX);
    const harness = await RouterTestingHarness.create(ACCOUNTS_PAGE);
    const accounts = TestBed.inject(AccountService);
    http.expectOne(ACCOUNTS_API).flush([accountX]);
    harness.detectChanges();
    expect(accounts.eligibleTransactions().length).toBeGreaterThan(0);
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button.refresh')!.click();
    expect(accounts.eligibleTransactions()).toEqual([]);
    session.verifyCustomerForAccountRefresh().subscribe();
    const check = http.expectOne(CURRENT_USER_API);
    if (status) check.flush({}, { status, statusText: 'Unavailable' });
    else check.error(new ProgressEvent('error'));
    harness.detectChanges();
    expect(session.status()).toBe('verification-error');
    expect(session.user()).toBeNull();
    http.expectNone(ACCOUNTS_API);
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button.retry')!.click();
    http.expectOne(CURRENT_USER_API).flush(customerY);
    harness.detectChanges();
    http.expectOne(ACCOUNTS_API).flush([accountY]);
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('Account 82');
    expect(accounts.eligibleTransactions().length).toBeGreaterThan(0);
  });

  it.each(['EMPLOYEE', 'ADMIN'] as const)('restores a verified %s without a customer read', role => {
    session.setUser(customerX);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const read = vi.fn();
    session.verifyCustomerForAccountRefresh().subscribe(read);
    http.expectOne(CURRENT_USER_API).flush({ ...customerY, role });
    expect(read).not.toHaveBeenCalled();
    expect(session.role()).toBe(role);
    expect(navigate).toHaveBeenCalledWith('/' + role.toLowerCase() + '/dashboard', { replaceUrl: true });
  });

  it('replaces CSRF even for the same identity and ignores a late token', async () => {
    session.setUser(customerX);
    const tokens = TestBed.inject(CsrfTokenService);
    const stale = vi.fn();
    tokens.getToken().subscribe({ error: stale });
    const old = http.expectOne(CSRF_API);
    session.verifyCustomerForAccountRefresh().subscribe();
    http.expectOne(CURRENT_USER_API).flush(customerX);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const done = session.logout();
    http.expectOne(CSRF_API).flush({ headerName: 'X-CSRF-TOKEN', token: 'new' });
    old.flush({ headerName: 'X-CSRF-TOKEN', token: 'old' });
    expect(stale).toHaveBeenCalledOnce();
    const logout = http.expectOne('/api/auth/logout');
    expect(logout.request.headers.get('X-CSRF-TOKEN')).toBe('new');
    logout.flush(null, { status: 204, statusText: 'No Content' });
    await done;
    expect(session.user()).toBeNull();
  });

  it('distinguishes business conflicts, prevents stale writes and never replays mutations', () => {
    session.setUser(customerX);
    const client = TestBed.inject(HttpClient);
    const error = vi.fn();
    client.post(invites + '/41/accept', {}).subscribe({ error });
    http.expectOne(CSRF_API).flush({ headerName: 'X-CSRF-TOKEN', token: 'current' });
    http.expectOne(invites + '/41/accept').flush({ ...conflict, code: 'INVITATION_CONFLICT' }, denied);
    expect(session.user()).toBe(customerX);
    http.expectNone(CURRENT_USER_API);
    const url = ACCOUNTS_API + '/41/deposit';
    client.post(url, {}).subscribe({ error });
    const mutation = http.expectOne(url);
    expect(mutation.request.headers.get('X-Expected-User-Id')).toBe('7');
    mutation.flush(conflict, denied);
    client.post(url, {}).subscribe({ error });
    http.expectNone(url);
    http.expectOne(CURRENT_USER_API).flush(customerY);
    expect(error).toHaveBeenCalledTimes(3);
    http.expectNone(url);
  });

  it('drops late invitation and verification responses after another login', () => {
    session.setUser(customerX);
    const accept = vi.fn();
    TestBed.inject(HttpClient).get(invites).subscribe(accept);
    session.verifyCustomerForAccountRefresh().subscribe(accept);
    session.loginHelper(customerY);
    http.expectOne(invites).flush([{ accountId: 41 }]);
    http.expectOne(CURRENT_USER_API).flush(customerX);
    expect(session.user()).toEqual(customerY);
    expect(accept).not.toHaveBeenCalled();
  });

  it('ignores late successes and 401s from before same-user revalidation', () => {
    session.setUser(customerX);
    const client = TestBed.inject(HttpClient);
    const accept = vi.fn();
    client.get(invites).subscribe(accept);
    client.get(ACCOUNTS_API).subscribe({ error: accept });
    session.verifyCustomerForAccountRefresh().subscribe();
    http.expectOne(CURRENT_USER_API).flush(customerX);
    http.expectOne(invites).flush([{ accountId: 41 }]);
    http.expectOne(ACCOUNTS_API).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(accept).not.toHaveBeenCalled();
    expect(session.user()).toBe(customerX);
  });

  it('requires explicit retry after a persistent mismatch instead of looping', () => {
    session.setUser(customerX);
    const client = TestBed.inject(HttpClient);
    const error = vi.fn();
    client.get(invites).subscribe({ error });
    http.expectOne(invites).flush(conflict, denied);
    http.expectOne(CURRENT_USER_API).flush(customerX);
    client.get(invites).subscribe({ error });
    http.expectOne(invites).flush(conflict, denied);
    expect(session.status()).toBe('verification-error');
    expect(error).toHaveBeenCalledTimes(2);
    http.expectNone(CURRENT_USER_API);
  });
});

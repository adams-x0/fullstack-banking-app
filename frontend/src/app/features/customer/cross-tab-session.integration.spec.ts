import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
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
        provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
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

    // The existing session restoration path can initialize CSRF after /me.
    // If it does, complete the mocked token request before checking the page.
    for (const request of http.match({ method: 'GET', url: CSRF_API })) {
      request.flush({ headerName: 'X-CSRF-TOKEN', token: 'test-only' });
    }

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
});

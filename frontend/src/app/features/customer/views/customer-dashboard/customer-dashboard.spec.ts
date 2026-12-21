import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { CUSTOMER_DESTINATIONS } from '../../../../core/constants/customer-destinations';
import { NotificationService } from '../../../../core/services/notification.service';
import { routes } from '../../../../app.routes';
import { errorInterceptor } from '../../../../core/interceptors/error.interceptor';
import { SessionService } from '../../../../core/services/session.service';
import { dashboardLayoutRoutes } from '../../../../layouts/dashboard-layout/dashboard-layout.routes';
import { CustomerDashboard } from './customer-dashboard';
import { provideRouter, Router } from '@angular/router';

const customer = { userId: 7, username: 'ash', role: 'CUSTOMER' } as const;
const invitationsUrl = '/api/accounts/invitations';
const row = {
  accountId: 42,
  accountType: 'JOINT',
  status: 'PENDING',
  appliedBy: 7,
  balance: 50,
  appliedAt: '2026-06-10T12:00:00Z',
};

describe('CustomerDashboard', () => {
  let http: HttpTestingController;
  let session: SessionService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(dashboardLayoutRoutes),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
    session.setUser(customer);
  });
  afterEach(() => http.verify());

  it('shares one read inside the lazy layout and refreshes on return', async () => {
    const harness = await RouterTestingHarness.create('/customer');
    const root = harness.routeNativeElement!;
    expect(root.matches('app-dashboard-layout')).toBe(true);
    expect(root.querySelector('app-customer-profile-summary')?.textContent).toContain(
      'Welcome back, ash',
    );
    expect(root.querySelector('app-customer-quick-actions')).toBeTruthy();
    http.expectOne('/api/accounts').flush([row]);
    http.expectOne(invitationsUrl).flush([
      {
        accountId: 9,
        applicantId: 3,
        applicantUsername: 'lee',
        ownershipStatus: 'INVITED',
        accountType: 'JOINT',
        accountStatus: 'PENDING',
        invitedAt: '2026-02-01T12:00:00Z',
      },
    ]);
    await harness.fixture.whenStable();
    expect(root.textContent).toContain('lee invited you');
    expect(root.querySelector('#invitations + strong')?.textContent).toBe('1');
    expect(
      root.querySelector('app-customer-account-overview app-account-card')?.textContent,
    ).toContain('42');
    expect(root.querySelector('app-pending-applications-invitations')?.textContent).toContain(
      'Joint account 42',
    );
    await harness.navigateByUrl('/customer/accounts/42');
    http.expectOne('/api/accounts/42').flush(row);
    await harness.navigateByUrl('/customer/dashboard');
    http.expectOne(invitationsUrl).flush([]);
    http.expectOne('/api/accounts').flush([]);
    await harness.fixture.whenStable();
    expect(root.textContent).toContain('No accounts yet');
  });

  it('links to tracking without extra dashboard reads and keeps the preview concise', async () => {
    const fixture = TestBed.createComponent(CustomerDashboard);
    fixture.detectChanges();
    http
      .expectOne('/api/accounts')
      .flush([row, row, ...[43, 44, 45].map((accountId) => ({ ...row, accountId }))]);
    http.expectOne(invitationsUrl).flush([]);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('#applications + strong')?.textContent).toBe('4');
    expect(
      root.querySelectorAll('app-pending-applications-invitations app-account-status-badge'),
    ).toHaveLength(3);
    expect(
      root.querySelector('app-customer-quick-actions a[href="/customer/applications"]'),
    ).toBeTruthy();
    expect(
      root.querySelector(
        'app-pending-applications-invitations a[href="/customer/applications?status=PENDING"]',
      ),
    ).toBeTruthy();
  });

  it.each([{}, [{ accountId: 0 }]])(
    'does not present an unreadable account list as an empty balance (%j)',
    async (body) => {
      const fixture = TestBed.createComponent(CustomerDashboard);
      fixture.detectChanges();
      http.expectOne('/api/accounts').flush(body);
      http.expectOne(invitationsUrl).flush([]);
      await fixture.whenStable();
      expect(fixture.nativeElement.textContent).toContain('Account summary unavailable');
      expect(fixture.nativeElement.textContent).not.toContain('No accounts yet');
      expect(fixture.nativeElement.querySelector('a[href*="/transactions/"]')).toBeNull();
    },
  );

  it('keeps the profile and actions through loading, failure and retry', async () => {
    const fixture = TestBed.createComponent(CustomerDashboard);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('app-loading-spinner')).toBeTruthy();
    http.expectOne(invitationsUrl).flush([]);
    http
      .expectOne('/api/accounts')
      .flush('internal exception', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(root.textContent).toContain('Welcome back, ash');
    expect(root.textContent).toContain('Quick actions');
    expect(root.textContent).toContain('Retry accounts above');
    expect(root.textContent).not.toContain('internal exception');
    root.querySelector<HTMLButtonElement>('app-customer-account-overview button')!.click();
    fixture.detectChanges();
    http.expectOne('/api/accounts').flush([]);
    await fixture.whenStable();
    expect(root.textContent).toContain('No accounts yet');
  });

  it('cancels reads when the session changes and hides customer data on logout', async () => {
    const fixture = TestBed.createComponent(CustomerDashboard);
    fixture.detectChanges();
    const old = http.expectOne('/api/accounts');
    const oldInvites = http.expectOne(invitationsUrl);
    session.setUser({ ...customer, userId: 8, username: 'sam' });
    fixture.detectChanges();
    expect(old.cancelled).toBe(true);
    expect(oldInvites.cancelled).toBe(true);
    http.expectOne(invitationsUrl).flush([]);
    http.expectOne('/api/accounts').flush([row]);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Joint account 42');
    session.clear();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('42');
    expect(fixture.nativeElement.textContent).not.toContain('sam');
  });

  it('retries invitation errors without reloading pending applications', async () => {
    const fixture = TestBed.createComponent(CustomerDashboard);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    http.expectOne('/api/accounts').flush([row]);
    http.expectOne(invitationsUrl).flush('private', { status: 503, statusText: 'Offline' });
    await fixture.whenStable();
    expect(root.textContent).toContain('Joint account 42');
    expect(root.textContent).not.toContain('private');
    expect(root.querySelector('#invitations + strong')).toBeNull();
    root.querySelector<HTMLButtonElement>('app-pending-applications-invitations button')!.click();
    fixture.detectChanges();
    http.expectOne(invitationsUrl).flush([]);
    await fixture.whenStable();
    expect(root.textContent).toContain('No pending invitations');
  });

  it('distinguishes a missing invitation endpoint from an empty list', async () => {
    const fixture = TestBed.createComponent(CustomerDashboard);
    fixture.detectChanges();
    http.expectOne('/api/accounts').flush([]);
    http.expectOne(invitationsUrl).flush(null, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain("Invitations aren't available");
    expect(root.textContent).not.toContain('No pending invitations');
    expect(root.querySelector('#invitations + strong')).toBeNull();
    expect(root.textContent).toContain('No pending applications');
  });

  it.each(['accept', 'decline'])(
    'refreshes dashboard counts after a confirmed %s',
    async (action) => {
      const harness = await RouterTestingHarness.create('/customer/invitations');
      const root = harness.routeNativeElement!;
      http.expectOne(invitationsUrl).flush([
        {
          accountId: 42,
          applicantId: 3,
          applicantUsername: 'lee',
          ownershipStatus: 'INVITED',
          accountType: 'JOINT',
          accountStatus: 'PENDING',
          invitedAt: row.appliedAt,
        },
      ]);
      await harness.fixture.whenStable();
      const dialog = root.querySelector('app-joint-invitations dialog')!;
      Object.assign(dialog, {
        showModal: () => dialog.setAttribute('open', ''),
        close: () => dialog.removeAttribute('open'),
      });
      root
        .querySelector<HTMLButtonElement>(
          'article button[aria-label^="' + (action === 'accept' ? 'Accept' : 'Decline') + '"]',
        )!
        .click();
      harness.detectChanges();
      dialog.querySelector<HTMLButtonElement>('.confirm')!.click();
      harness.detectChanges();
      http.expectOne({ method: 'POST', url: invitationsUrl + '/42/' + action }).flush({
        accountId: 42,
        userId: 7,
        accountStatus: 'PENDING',
        ownershipStatus: action === 'accept' ? 'ACCEPTED' : 'DECLINED',
        respondedAt: row.appliedAt,
      });
      harness.detectChanges();
      http.expectOne(invitationsUrl).flush([]);
      await harness.fixture.whenStable();
      expect(root.textContent).toContain('No pending invitations');
      await harness.navigateByUrl('/customer/dashboard');
      http.expectOne('/api/accounts').flush(action === 'accept' ? [{ ...row, appliedBy: 3 }] : []);
      http.expectOne(invitationsUrl).flush([]);
      await harness.fixture.whenStable();
      expect(root.querySelector('#invitations + strong')?.textContent).toBe('0');
      expect(root.querySelector('#applications + strong')?.textContent).toBe(
        action === 'accept' ? '1' : '0',
      );
    },
  );

  it('uses fresh balances and pending rows on return, linking only to finished views', async () => {
    const harness = await RouterTestingHarness.create('/customer/dashboard');
    const root = harness.routeNativeElement!;
    const approved = { ...row, status: 'APPROVED' };
    http.expectOne('/api/accounts').flush([approved, approved]);
    http.expectOne(invitationsUrl).flush([]);
    await harness.fixture.whenStable();
    expect(root.querySelector('.metrics dd')?.textContent).toBe('$50.00');
    // Accounts, applications, invitations, plus the finished deposit and withdraw pages.
    expect(root.querySelectorAll('app-customer-quick-actions a')).toHaveLength(5);
    for (const url of ['/customer/accounts', '/customer/accounts/42']) {
      await harness.navigateByUrl(url);
      http
        .expectOne(url.replace('/customer', '/api'))
        .flush(url.endsWith('42') ? approved : [approved]);
      await harness.fixture.whenStable();
      expect(root.querySelector('a[href*="/transactions/deposit"]')).not.toBeNull();
      expect(
        root.querySelector('a[href*="/transactions/transfer"], a[href*="/applications/"]'),
      ).toBeNull();
    }
    await harness.navigateByUrl('/customer/dashboard');
    http.expectOne('/api/accounts').flush([
      { ...approved, balance: 75 },
      { ...row, accountId: 45 },
    ]);
    http.expectOne(invitationsUrl).flush([]);
    await harness.fixture.whenStable();
    expect(root.querySelector('.metrics dd')?.textContent).toBe('$75.00');
    expect(root.querySelector('#applications + strong')?.textContent).toBe('1');
  });

  it('does not reuse loaded data for a new session with the same ID', async () => {
    const fixture = TestBed.createComponent(CustomerDashboard);
    fixture.detectChanges();
    http.expectOne('/api/accounts').flush([row]);
    http.expectOne(invitationsUrl).flush([]);
    await fixture.whenStable();
    session.setUser({ ...customer });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Joint account 42');
    http.expectOne('/api/accounts').flush([]);
    http.expectOne(invitationsUrl).flush([]);
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('No accounts yet');
  });

  it('does not read accounts for other roles', () => {
    session.setUser({ ...customer, role: 'EMPLOYEE' });
    const fixture = TestBed.createComponent(CustomerDashboard);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-customer-profile-summary')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('A customer session is required');
    http.expectNone('/api/accounts');
    http.expectNone(invitationsUrl);
  });
});

it('redirects a signed-out dashboard visitor to login', async () => {
  TestBed.configureTestingModule({ providers: [provideRouter(routes)] });

  await RouterTestingHarness.create('/customer/dashboard');

  // The production router now mounts the dashboard behind its auth guard.
  const router = TestBed.inject(Router);
  const destination = router.parseUrl(router.url);

  expect(destination.root.children['primary']?.segments.map((segment) => segment.path)).toEqual([
    'login',
  ]);
  expect(destination.queryParams['returnUrl']).toBe('/customer/dashboard');
});

describe('customer banking navigation', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        {
          provide: CUSTOMER_DESTINATIONS,
          useValue: { applications: ['INDIVIDUAL'], transactions: ['TRANSFER'] },
        },
      ],
    });
    TestBed.inject(SessionService).setUser(customer);
  });
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shares eligibility with the sidebar and distinguishes account-specific links', async () => {
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create('/customer/dashboard');
    const root = harness.routeNativeElement!;
    const approved = { ...row, status: 'APPROVED' };
    const transfer = 'a[href="/customer/transactions/transfer"]';
    expect(root.querySelector(transfer)).toBeNull();
    expect(
      root.querySelector('app-customer-quick-actions a[href="/customer/applications/individual"]'),
    ).toBeTruthy();
    http.expectOne('/api/accounts').flush([approved]);
    http.expectOne(invitationsUrl).flush([]);
    await harness.fixture.whenStable();
    expect(root.querySelector('app-sidebar ' + transfer)).toBeTruthy();
    expect(root.querySelector('app-customer-quick-actions ' + transfer)).toBeTruthy();
    expect(
      root.querySelector('a[href*="/deposit"], a[href*="/withdraw"], a[href*="/joint"]'),
    ).toBeNull();
    for (const url of ['/customer/accounts', '/customer/accounts/42']) {
      await harness.navigateByUrl(url);
      http
        .expectOne(url.replace('/customer', '/api'))
        .flush(url.endsWith('42') ? approved : [approved]);
      await harness.fixture.whenStable();
      expect(
        root.querySelector('main a[href="/customer/transactions/transfer?accountId=42"]'),
      ).toBeTruthy();
      expect(root.querySelector('a[href*="/deposit"]')).toBeNull();
    }
    root.querySelector<HTMLButtonElement>('button.refresh')!.click();
    harness.detectChanges();
    expect(root.querySelector('a[href*="/transfer"]')).toBeNull();
    http.expectOne('/api/auth/me').flush(customer);
    http.expectOne('/api/accounts/42').flush(row);
    await harness.fixture.whenStable();
    expect(root.querySelector('a[href*="/transfer"]')).toBeNull();
  });

  it.each(['EMPLOYEE', 'ADMIN'] as const)(
    'denies direct customer navigation to %s without customer reads',
    async (role) => {
      TestBed.inject(SessionService).setUser({ ...customer, role });
      await RouterTestingHarness.create('/customer/accounts/42');
      expect(TestBed.inject(Router).url).toBe('/access-denied');
      expect(TestBed.inject(SessionService).role()).toBe(role);
    },
  );

  it('removes banking data and redirects once on expiration', async () => {
    const http = TestBed.inject(HttpTestingController);
    const harness = await RouterTestingHarness.create('/customer/dashboard');
    http.expectOne('/api/accounts').flush([{ ...row, status: 'APPROVED' }]);
    await vi.waitFor(() => {
      harness.detectChanges();
      expect(harness.routeNativeElement?.textContent).toContain('$50.00');
    });
    http
      .expectOne(invitationsUrl)
      .flush(
        { code: 'AUTHENTICATION_REQUIRED', message: 'Sign in', fieldErrors: {} },
        { status: 401, statusText: 'Unauthorized' },
      );
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toContain('/login?returnUrl=');
    expect(harness.routeNativeElement?.textContent).not.toContain('$50.00');
    expect(TestBed.inject(NotificationService).error()).toContain('expired');
    http.expectNone('/api/auth/me');
  });
});

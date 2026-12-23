import { vi } from 'vitest';
import { CsrfTokenService } from './core/services/csrf-token.service';
import { NotificationService } from './core/services/notification.service';
import { of, throwError } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { ApiError } from './core/models/api-error.model';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { dashboardLayoutRoutes } from './layouts/dashboard-layout/dashboard-layout.routes';
import type { UserRole } from './core/models/user-role.model';
import { SessionService } from './core/services/session.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

describe('application routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: AuthService,
          useValue: {
            getCurrentUser: () =>
              throwError(() => new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Sign in')),
          },
        },
      ],
    });
  });

  it('redirects the root to login and renders auth destinations within Public Layout', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(harness.routeNativeElement?.matches('app-public-layout')).toBe(true);
    expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toBe('Sign in');

    const createAccount = harness.routeNativeElement!.querySelector<HTMLAnchorElement>(
      'main a[href="/register"]',
    )!;
    createAccount.click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/register'));
    harness.detectChanges();
    expect(harness.routeNativeElement?.matches('app-public-layout')).toBe(true);
    expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toBe('Register');
  });

  it.each([
    ['/access-denied', 'Access Denied'],
    ['/not-found', 'Page not found'],
    ['/unknown/path?source=test', 'Page not found'],
  ])('renders the error destination at %s without rewriting the URL', async (url, heading) => {
    const harness = await RouterTestingHarness.create(url);
    expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toBe(heading);
    expect(TestBed.inject(Router).url).toBe(url);
    expect(routes.at(-1)?.path).toBe('**');
  });

  it.each([
    '/customer/accounts/42',
    '/customer/invitations',
    '/customer/applications',
    '/customer/applications/individual',
    '/customer/applications/joint',
    '/employee/customers',
    '/admin/transactions/transfer',
  ])('redirects signed-out visitors from %s to sign in', async (url) => {
    await RouterTestingHarness.create(url);

    const router = TestBed.inject(Router);
    const destination = router.parseUrl(router.url);

    // The authentication guard preserves the requested URL for sign-in.
    expect(destination.root.children['primary']?.segments.map((segment) => segment.path)).toEqual([
      'login',
    ]);
    expect(destination.queryParams['returnUrl']).toBe(url);
  });
});

describe('prepared dashboard routes in a test-only router', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(dashboardLayoutRoutes),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
  });
  function signInForDashboardRoute(url: string): void {
    const area = url.split('/')[1];

    // Give each route test a user who belongs in the dashboard it opens.
    const roles: Readonly<Partial<Record<string, UserRole>>> = {
      customer: 'CUSTOMER',
      employee: 'EMPLOYEE',
      admin: 'ADMIN',
    };

    const role = roles[area];
    if (!role) {
      throw new Error(`No dashboard role for test URL: ${url}`);
    }

    TestBed.inject(SessionService).setUser({
      userId: 1,
      username: 'routing-test-user',
      role,
    });
  }

  it.each([
    ['/customer', '/customer/dashboard', 'Customer dashboard'],
    ['/employee', '/employee/dashboard', 'Employee dashboard'],
    ['/admin', '/admin/dashboard', 'Administrator dashboard'],
  ])('redirects %s to its dashboard inside Dashboard Layout', async (url, destination, heading) => {
    signInForDashboardRoute(url);
    const harness = await RouterTestingHarness.create(url);
    expect(harness.routeNativeElement?.matches('app-dashboard-layout')).toBe(true);
    expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toBe(heading);
    expect(TestBed.inject(Router).url).toBe(destination);
  });

  it('loads invitations in the prepared dashboard layout', async () => {
    // The customer guard needs a signed-in customer before it opens this route.
    signInForDashboardRoute('/customer/invitations');
    const harness = await RouterTestingHarness.create('/customer/invitations');
    TestBed.inject(HttpTestingController).expectOne('/api/accounts/invitations').flush([]);
    harness.detectChanges();
    expect(harness.routeNativeElement?.matches('app-dashboard-layout')).toBe(true);
    expect(
      harness.routeNativeElement?.querySelector('main app-joint-invitations h1')?.textContent,
    ).toBe('Joint account invitations');
  });

  it.each([
    ['/customer/transactions/deposit', 'Deposit funds'],
    ['/customer/transactions/withdraw', 'Withdraw funds'],
  ])('opens %s inside the guarded dashboard layout', async (url, heading) => {
    signInForDashboardRoute(url);
    const harness = await RouterTestingHarness.create(url);
    TestBed.inject(HttpTestingController).expectOne('/api/accounts').flush([]);
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.matches('app-dashboard-layout')).toBe(true);
    expect(
      harness.routeNativeElement?.querySelector('main app-account-transaction h1')?.textContent,
    ).toBe(heading);
    expect(harness.routeNativeElement?.textContent).toContain('No eligible accounts');
  });

  it.each([
    ['/admin/transactions/deposit', 'Deposit to an account'],
    ['/admin/transactions/withdraw', 'Withdraw from an account'],
    ['/admin/transactions/transfer', 'Transfer between accounts'],
  ])('opens %s for an admin, reading accounts from the admin endpoint', async (url, heading) => {
    signInForDashboardRoute(url);
    const harness = await RouterTestingHarness.create(url);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/bank/accounts').flush([]);
    http.expectNone('/api/accounts');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.matches('app-dashboard-layout')).toBe(true);
    expect(
      harness.routeNativeElement?.querySelector('main app-admin-transaction h1')?.textContent,
    ).toBe(heading);
    expect(harness.routeNativeElement?.textContent).toContain('No approved accounts');
  });

  it('opens /admin/accounts for an admin, listing every account from the admin endpoint', async () => {
    signInForDashboardRoute('/admin/accounts');
    const harness = await RouterTestingHarness.create('/admin/accounts');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/bank/accounts').flush([]);
    http.expectNone('/api/accounts');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.matches('app-dashboard-layout')).toBe(true);
    expect(
      harness.routeNativeElement?.querySelector('main app-admin-account-list h1')?.textContent,
    ).toBe('All Bank Accounts');
    expect(harness.routeNativeElement?.textContent).toContain('No Bank Accounts');
  });

  it('opens /admin/accounts/:id for an admin with the id from the URL', async () => {
    signInForDashboardRoute('/admin/accounts/99');
    const harness = await RouterTestingHarness.create('/admin/accounts/99');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/bank/accounts/99').flush({
      accountId: 99,
      accountType: 'INDIVIDUAL',
      balance: 0,
      status: 'APPROVED',
      appliedAt: '2026-12-01T10:00:00Z',
      reviewedAt: '2026-12-02T09:00:00Z',
      appliedBy: 42,
      reviewedBy: 3,
    });
    http.expectNone('/api/accounts/99');
    await harness.fixture.whenStable();
    expect(
      harness.routeNativeElement?.querySelector('main app-admin-account-details h1')?.textContent,
    ).toBe('Account Details');
    expect(harness.routeNativeElement?.textContent).toContain('Cancel account');

    let leaf: ActivatedRouteSnapshot = TestBed.inject(Router).routerState.snapshot.root;
    while (leaf.firstChild) {
      leaf = leaf.firstChild;
    }
    expect(leaf.paramMap.get('id')).toBe('99');
  });

  it('opens the admin transactions page with links to all three operations', async () => {
    signInForDashboardRoute('/admin/transactions');
    const harness = await RouterTestingHarness.create('/admin/transactions');
    const links = Array.from(
      harness.routeNativeElement!.querySelectorAll('main app-admin-transactions-home a'),
      (link) => link.getAttribute('href'),
    );
    expect(links).toEqual([
      '/admin/transactions/deposit',
      '/admin/transactions/withdraw',
      '/admin/transactions/transfer',
    ]);
  });

  it('opens application tracking inside the guarded dashboard layout', async () => {
    signInForDashboardRoute('/customer/applications');
    const harness = await RouterTestingHarness.create('/customer/applications');
    TestBed.inject(HttpTestingController).expectOne('/api/accounts').flush([]);
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.matches('app-dashboard-layout')).toBe(true);
    expect(
      harness.routeNativeElement?.querySelector('main app-application-status h1')?.textContent,
    ).toBe('Application status');
    expect(harness.routeNativeElement?.textContent).toContain('No applications yet');
  });

  it.each([
    ['/customer/applications/individual', 'app-individual-application', 'Individual application'],
    ['/customer/applications/joint', 'app-joint-application', 'Joint application'],
  ])(
    'renders the application form at %s inside the customer dashboard',
    async (url, view, heading) => {
      signInForDashboardRoute(url);
      const harness = await RouterTestingHarness.create(url);

      expect(harness.routeNativeElement?.matches('app-dashboard-layout')).toBe(true);
      expect(harness.routeNativeElement?.querySelector(`main ${view} h1`)?.textContent).toBe(
        heading,
      );
      expect(TestBed.inject(Router).url).toBe(url);

      // Opening the form must not create an application.
      TestBed.inject(HttpTestingController).expectNone((request) => request.method === 'POST');
    },
  );

  it('loads real admin summary counts and links to the staff and banking workflows', async () => {
    signInForDashboardRoute('/admin/dashboard');
    const harness = await RouterTestingHarness.create('/admin/dashboard');
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/bank/accounts').flush([
      { accountId: 1, status: 'PENDING', accountType: 'INDIVIDUAL', balance: 0 },
      { accountId: 2, status: 'APPROVED', accountType: 'JOINT', balance: 1 },
    ]);
    await harness.fixture.whenStable();
    const root = harness.routeNativeElement!;
    expect(
      Array.from(root.querySelectorAll('main .metrics dd'), (el) => el.textContent?.trim()),
    ).toEqual(['2', '1', '1']);
    for (const path of ['accounts', 'customers', 'applications', 'transactions']) {
      expect(root.querySelector('main a[href="/admin/' + path + '"]')).toBeTruthy();
    }
    http.expectNone('/api/accounts');
  });

  it.each([
    ['/customer/transactions', 'My Bank Accounts'],
    ['/customer/transactions/transfer', 'Transfer funds'],
    ['/admin/customers', 'Customers'],
    ['/admin/customers/42', 'Customer details', '42'],
  ])('resolves the nested lazy route %s', async (url, heading, id?: string) => {
    signInForDashboardRoute(url);
    const harness = await RouterTestingHarness.create(url);
    expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toBe(heading);

    let leaf: ActivatedRouteSnapshot = TestBed.inject(Router).routerState.snapshot.root;
    while (leaf.firstChild) {
      leaf = leaf.firstChild;
    }
    expect(leaf.paramMap.get('id')).toBe(id ?? null);
  });
});

describe('session restoration with production routes', () => {
  const getCurrentUser = vi.fn<AuthService['getCurrentUser']>();
  const getToken = vi.fn(() => of({ headerName: 'X-CSRF-TOKEN', token: 'test' }));

  beforeEach(() => {
    getCurrentUser.mockReset();
    getToken.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { getCurrentUser } },
        { provide: CsrfTokenService, useValue: { getToken, clear: vi.fn() } },
      ],
    });
  });

  afterEach(() => TestBed.inject(SessionService).clear());

  for (const role of ['CUSTOMER', 'EMPLOYEE', 'ADMIN']) {
    const home = '/' + role.toLowerCase() + '/dashboard';
    it.each(['/', '/login', '/register'])('redirects ' + role + ' from %s once', async (url) => {
      getCurrentUser.mockReturnValue(of({ userId: 7, username: 'sam', role }));
      await RouterTestingHarness.create(url);
      expect(TestBed.inject(Router).url).toBe(home);
      expect(getCurrentUser).toHaveBeenCalledTimes(1);
      expect(getToken).toHaveBeenCalledTimes(1);
    });

    it(
      'restores ' + role + ' on Access Denied and preserves the session after a wrong-area visit',
      async () => {
        getCurrentUser.mockReturnValue(of({ userId: 7, username: 'sam', role }));
        const harness = await RouterTestingHarness.create('/access-denied');
        expect(harness.routeNativeElement?.querySelector('a')?.getAttribute('href')).toBe(home);
        await harness.navigateByUrl(home);
        await harness.navigateByUrl(
          role === 'ADMIN' ? '/customer/invitations' : '/admin/dashboard',
        );
        expect(TestBed.inject(Router).url).toBe('/access-denied');
        expect(TestBed.inject(SessionService).role()).toBe(role);
        expect(getCurrentUser).toHaveBeenCalledTimes(1);
      },
    );
  }

  it.each(['CUSTOMER', 'EMPLOYEE'])(
    'keeps %s out of the admin money operations before any admin request',
    async (role) => {
      getCurrentUser.mockReturnValue(of({ userId: 7, username: 'sam', role }));
      const harness = await RouterTestingHarness.create('/admin/transactions');
      expect(TestBed.inject(Router).url).toBe('/access-denied');
      for (const url of [
        '/admin/transactions/deposit',
        '/admin/transactions/withdraw',
        '/admin/transactions/transfer',
      ]) {
        await harness.navigateByUrl(url);
        expect(TestBed.inject(Router).url).toBe('/access-denied');
      }
      TestBed.inject(HttpTestingController).expectNone('/api/v1/bank/accounts');
    },
  );

  it.each(['CUSTOMER', 'EMPLOYEE'])(
    'keeps %s out of admin account management before any admin request',
    async (role) => {
      getCurrentUser.mockReturnValue(of({ userId: 7, username: 'sam', role }));
      const harness = await RouterTestingHarness.create('/admin/accounts');
      expect(TestBed.inject(Router).url).toBe('/access-denied');
      await harness.navigateByUrl('/admin/accounts/42');
      expect(TestBed.inject(Router).url).toBe('/access-denied');
      const http = TestBed.inject(HttpTestingController);
      http.expectNone('/api/v1/bank/accounts');
      http.expectNone('/api/v1/bank/accounts/42');
      http.expectNone((request) => request.method === 'POST');
    },
  );

  it('preserves the protected path, query and fragment on refresh', async () => {
    getCurrentUser.mockReturnValue(of({ userId: 7, username: 'sam', role: 'CUSTOMER' }));
    const url = '/customer/applications?status=PENDING#list';
    await RouterTestingHarness.create(url);
    expect(TestBed.inject(Router).url).toBe(url);
    expect(getCurrentUser).toHaveBeenCalledTimes(1);
    TestBed.inject(HttpTestingController).expectOne('/api/accounts').flush([]);
  });

  it('blocks banking content on failed verification without a login loop', async () => {
    getCurrentUser.mockReturnValue(
      throwError(() => new ApiError(503, 'UNKNOWN_ERROR', 'Unavailable')),
    );
    const harness = await RouterTestingHarness.create('/customer/accounts');
    const router = TestBed.inject(Router);
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe('/customer/accounts');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Sign in');
    expect(TestBed.inject(NotificationService).error()).toContain('verify');
    expect(getCurrentUser).toHaveBeenCalledTimes(1);
    TestBed.inject(HttpTestingController).expectNone('/api/accounts');
  });

  it.each(['/customer/applications/individual', '/customer/applications/joint'])(
    'blocks an employee from opening customer application route %s',
    async (url) => {
      // Seed a valid staff session so the customer role guard makes the decision.
      const session = TestBed.inject(SessionService);
      session.setUser({ userId: 12, username: 'staff-test', role: 'EMPLOYEE' });

      const harness = await RouterTestingHarness.create(url);

      expect(TestBed.inject(Router).url).toBe('/access-denied');
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Access Denied');
      expect(session.role()).toBe('EMPLOYEE');
    },
  );
});

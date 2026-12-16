import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { dashboardLayoutRoutes } from './layouts/dashboard-layout/dashboard-layout.routes';
import type { UserRole } from './core/models/user-role.model';
import { SessionService } from './core/services/session.service';

describe('application routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
  });

  it('redirects the root to login and renders auth destinations within Public Layout', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(TestBed.inject(Router).url).toBe('/login');
    expect(harness.routeNativeElement?.matches('app-public-layout')).toBe(true);
    expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toBe('Sign in');

    await harness.navigateByUrl('/register');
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

  it.each(['/customer/accounts/42', '/employee/customers', '/admin/transactions/transfer'])(
    'keeps the prepared dashboard destination %s inactive in production',
    async (url) => {
      const harness = await RouterTestingHarness.create(url);
      expect(harness.routeNativeElement?.matches('app-not-found')).toBe(true);
      expect(TestBed.inject(Router).url).toBe(url);
    },
  );
});

describe('prepared dashboard routes in a test-only router', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(dashboardLayoutRoutes)] });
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

  it.each([
    ['/customer/accounts/42', 'Account details', '42'],
    ['/customer/applications', 'Applications'],
    ['/customer/applications/individual', 'Individual application'],
    ['/customer/applications/joint', 'Joint application'],
    ['/customer/invitations', 'Invitations'],
    ['/customer/transactions', 'Transactions'],
    ['/customer/transactions/deposit', 'Deposit'],
    ['/customer/transactions/withdraw', 'Withdraw'],
    ['/customer/transactions/transfer', 'Transfer'],
    ['/employee/customers', 'Customers'],
    ['/employee/customers/11', 'Customer details', '11'],
    ['/employee/applications', 'Applications'],
    ['/admin/customers', 'Customers'],
    ['/admin/accounts', 'Accounts'],
    ['/admin/accounts/99', 'Account details', '99'],
    ['/admin/applications', 'Applications'],
    ['/admin/transactions', 'Transactions'],
    ['/admin/transactions/deposit', 'Deposit'],
    ['/admin/transactions/withdraw', 'Withdraw'],
    ['/admin/transactions/transfer', 'Transfer'],
  ])('resolves the nested lazy route %s', async (url, heading, id?: string) => {
    signInForDashboardRoute(url);
    const harness = await RouterTestingHarness.create(url);
    expect(
      harness.routeNativeElement?.querySelector('main app-route-unavailable h1')?.textContent,
    ).toBe(heading);

    let leaf: ActivatedRouteSnapshot = TestBed.inject(Router).routerState.snapshot.root;
    while (leaf.firstChild) {
      leaf = leaf.firstChild;
    }
    expect(leaf.paramMap.get('id')).toBe(id ?? null);
  });
});

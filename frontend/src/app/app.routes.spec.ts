import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { dashboardLayoutRoutes } from './layouts/dashboard-layout/dashboard-layout.routes';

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

  it.each([
    '/customer/accounts/42',
    '/customer/invitations',
    '/employee/customers',
    '/admin/transactions/transfer',
  ])('keeps the prepared dashboard destination %s inactive in production', async (url) => {
    const harness = await RouterTestingHarness.create(url);
    expect(harness.routeNativeElement?.matches('app-not-found')).toBe(true);
    expect(TestBed.inject(Router).url).toBe(url);
  });
});

describe('prepared dashboard routes in a test-only router', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter(dashboardLayoutRoutes)] });
  });

  it.each([
    ['/customer', '/customer/dashboard', 'Customer dashboard'],
    ['/employee', '/employee/dashboard', 'Employee dashboard'],
    ['/admin', '/admin/dashboard', 'Administrator dashboard'],
  ])('redirects %s to its dashboard inside Dashboard Layout', async (url, destination, heading) => {
    const harness = await RouterTestingHarness.create(url);
    expect(harness.routeNativeElement?.matches('app-dashboard-layout')).toBe(true);
    expect(harness.routeNativeElement?.querySelector('main h1')?.textContent).toBe(heading);
    expect(TestBed.inject(Router).url).toBe(destination);
  });

  it('loads invitations in the prepared dashboard layout', async () => {
    const harness = await RouterTestingHarness.create('/customer/invitations');
    expect(harness.routeNativeElement?.matches('app-dashboard-layout')).toBe(true);
    expect(
      harness.routeNativeElement?.querySelector('main app-joint-invitations h1')?.textContent,
    ).toBe('Joint account invitations');
  });

  it.each([
    ['/customer/applications', 'Applications'],
    ['/customer/applications/individual', 'Individual application'],
    ['/customer/applications/joint', 'Joint application'],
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

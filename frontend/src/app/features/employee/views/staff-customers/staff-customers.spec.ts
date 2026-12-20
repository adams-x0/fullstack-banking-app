import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import type { UserRole } from '../../../../core/models/user-role.model';
import { SessionService } from '../../../../core/services/session.service';
import type { CustomerAccountResponse } from '../../models/customer-account-response.model';

const CUSTOMERS_API = '/api/v1/bank/customers';
const EMPLOYEE = APP_ROUTES.employee;

const jane: CustomerAccountResponse = {
  userId: 7,
  username: 'jdoe',
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@example.test',
  role: 'CUSTOMER',
  accountId: 42,
  accountType: 'INDIVIDUAL',
  balance: 125.5,
  status: 'APPROVED',
};

const alex: CustomerAccountResponse = {
  userId: 8,
  username: 'asmith',
  firstName: 'Alex',
  lastName: 'Smith',
  email: 'alex@example.test',
  role: 'CUSTOMER',
  accountId: null,
  accountType: null,
  balance: null,
  status: null,
};

// Three rows belong to Jane, but only two are distinct accounts.
// Alex should still appear because a null account ID leaves the customer intact.
const rows: CustomerAccountResponse[] = [
  jane,
  jane,
  { ...jane, accountId: 43, accountType: 'JOINT', balance: null, status: 'PENDING' },
  alex,
];

describe('Employee dashboard and staff customers', () => {
  let http: HttpTestingController;
  let router: Router;
  let session: SessionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });

    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    session = TestBed.inject(SessionService);
  });

  afterEach(() => {
    http.verify();
    session.clear();
  });

  function signInAs(role: UserRole): void {
    // Seed identity so these tests exercise the real route guards without login.
    session.setUser({ userId: 12, username: 'route-test-user', role });
  }

  function receiveCustomers(harness: RouterTestingHarness, data = rows): HTMLElement {
    http.expectOne({ method: 'GET', url: CUSTOMERS_API }).flush(data);
    harness.detectChanges();
    return harness.routeNativeElement!;
  }

  it('links the employee dashboard to customers and application review', async () => {
    signInAs('EMPLOYEE');
    const harness = await RouterTestingHarness.create(EMPLOYEE.dashboard);

    const page = harness.routeNativeElement!;
    expect(page.matches('app-dashboard-layout')).toBe(true);
    expect(page.querySelector('app-employee-dashboard h1')?.textContent).toBe('Employee dashboard');
    expect(page.querySelector(`main a[href="${EMPLOYEE.customers}"]`)?.textContent).toContain(
      'View customers',
    );
    expect(page.querySelector(`main a[href="${EMPLOYEE.applications}"]`)?.textContent).toContain(
      'Pending application review',
    );
    http.expectNone(CUSTOMERS_API);
  });

  it('loads and searches unique customers in the guarded dashboard', async () => {
    signInAs('EMPLOYEE');
    const harness = await RouterTestingHarness.create(EMPLOYEE.customers);

    expect(harness.routeNativeElement?.querySelector('app-loading-spinner')?.textContent).toContain(
      'Loading customers',
    );

    const page = receiveCustomers(harness);
    expect(page.matches('app-dashboard-layout')).toBe(true);
    expect(page.querySelector('app-staff-customers h1')?.textContent).toBe('Customers');
    expect(page.querySelectorAll(`main a[href="${EMPLOYEE.customers}/7"]`)).toHaveLength(1);
    expect(page.querySelector(`main a[href="${EMPLOYEE.customers}/8"]`)?.textContent).toBe(
      'Alex Smith',
    );
    expect(page.querySelector('main')?.textContent).toContain('2 associated accounts');

    const search = page.querySelector<HTMLInputElement>('#staff-customer-search')!;
    search.value = '  JANE@EXAMPLE.TEST  ';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    harness.detectChanges();

    expect(page.querySelector(`main a[href="${EMPLOYEE.customers}/7"]`)).not.toBeNull();
    expect(page.querySelector(`main a[href="${EMPLOYEE.customers}/8"]`)).toBeNull();

    search.value = 'no-match';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    harness.detectChanges();

    expect(page.querySelector('main')?.textContent).toContain('No matching customers');
    // Search filters the loaded rows without sending another GET.
    http.expectNone(CUSTOMERS_API);
  });

  it('shows the directory empty state after a successful empty response', async () => {
    signInAs('EMPLOYEE');
    const harness = await RouterTestingHarness.create(EMPLOYEE.customers);
    const page = receiveCustomers(harness, []);

    expect(page.querySelector('main')?.textContent).toContain('No customers');
  });

  it('shows an error and can retry the customer lookup', async () => {
    signInAs('EMPLOYEE');
    const harness = await RouterTestingHarness.create(EMPLOYEE.customers);

    http.expectOne(CUSTOMERS_API).flush('Unavailable', {
      status: 503,
      statusText: 'Service Unavailable',
    });
    harness.detectChanges();

    const page = harness.routeNativeElement!;
    expect(page.querySelector('main [role="alert"]')?.textContent).toContain(
      'Customers could not be loaded.',
    );
    expect(page.querySelector('main')?.textContent).not.toContain('No customers');

    const retry = page.querySelector<HTMLButtonElement>('main button')!;
    expect(retry.textContent).toContain('Try again');
    retry.click();
    receiveCustomers(harness);

    expect(page.querySelector('main [role="alert"]')).toBeNull();
    expect(page.querySelector('main')?.textContent).toContain('Jane Doe');
  });

  it('derives customer details and preserves missing account balances', async () => {
    signInAs('EMPLOYEE');
    const harness = await RouterTestingHarness.create(`${EMPLOYEE.customers}/7`);
    const page = receiveCustomers(harness);
    const main = page.querySelector('main')!;

    expect(main.querySelector('h1')?.textContent).toBe('Customer details');
    expect(main.textContent).toContain('Jane Doe');
    expect(main.textContent).toContain('jane@example.test');
    expect(main.querySelectorAll('article')).toHaveLength(2);
    expect(main.textContent).toContain('$125.50');
    expect(main.textContent).toContain('Balance unavailable');
    expect(main.querySelectorAll('app-account-status-badge')).toHaveLength(2);
    expect(main.querySelector(`a[href="${EMPLOYEE.customers}"]`)).not.toBeNull();

    // The router reuses the detail component for a different :id.
    // The signal updates the selected row without fetching the directory again.
    await harness.navigateByUrl(`${EMPLOYEE.customers}/8`);
    expect(harness.routeNativeElement?.querySelector('main')?.textContent).toContain('Alex Smith');
    expect(harness.routeNativeElement?.querySelector('main')?.textContent).toContain(
      'No associated accounts',
    );
    http.expectNone(CUSTOMERS_API);
  });

  it('shows a missing customer state after lookup succeeds', async () => {
    signInAs('EMPLOYEE');
    const harness = await RouterTestingHarness.create(`${EMPLOYEE.customers}/999`);
    const page = receiveCustomers(harness);

    expect(page.querySelector('main')?.textContent).toContain('Customer not found');
    expect(page.querySelector(`main a[href="${EMPLOYEE.customers}"]`)).not.toBeNull();
  });

  it('redirects a signed-out visitor to sign-in without loading staff data', async () => {
    session.setUser(null);
    const target = `${EMPLOYEE.customers}/7`;

    await RouterTestingHarness.create(target);

    const destination = router.parseUrl(router.url);
    expect(destination.root.children['primary']?.segments.map((segment) => segment.path)).toEqual([
      'login',
    ]);
    expect(destination.queryParams['returnUrl']).toBe(target);
    http.expectNone(CUSTOMERS_API);
  });

  it.each(['CUSTOMER', 'ADMIN'] as const)(
    'denies the %s role access to the employee directory',
    async (role) => {
      signInAs(role);
      const harness = await RouterTestingHarness.create(EMPLOYEE.customers);

      expect(router.url).toBe(APP_ROUTES.accessDenied);
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Access Denied');
      expect(session.role()).toBe(role);
      http.expectNone(CUSTOMERS_API);
    },
  );
});

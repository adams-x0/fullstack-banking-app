import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { dashboardLayoutRoutes } from '../../layouts/dashboard-layout/dashboard-layout.routes';
import { ICON_PATHS } from '../../shared/components/icon/icon-paths';
import { USER_ROLES } from '../models/user-role.model';
import { ROLE_HOME, ROLE_ROOT } from './app-routes';
import { flattenNavigation, getNavigationForRole, NAVIGATION_CONFIG } from './navigation.config';
import { SessionService } from '../services/session.service';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

const labels = (role: (typeof USER_ROLES)[number]) =>
  flattenNavigation(NAVIGATION_CONFIG[role]).map((item) => item.label);

describe('NAVIGATION_CONFIG', () => {
  it('gives customers their own banking pages', () => {
    expect(NAVIGATION_CONFIG.CUSTOMER.map((item) => item.label)).toEqual([
      'Dashboard',
      'My Accounts',
      'Applications',
      'Invitations',
    ]);
    expect(labels('CUSTOMER')).not.toContain('Deposit');
  });

  it('includes only independently available customer destinations', () => {
    const links = flattenNavigation(
      getNavigationForRole('CUSTOMER', {
        applications: ['JOINT'],
        transactions: ['TRANSFER'],
      }),
    ).map((link) => link.route);
    expect(links).toContain('/customer/applications/joint');
    expect(links).toContain('/customer/transactions/transfer');
    expect(links).not.toContain('/customer/applications/individual');
    expect(links).not.toContain('/customer/transactions/deposit');
  });

  it('gives employees review pages only, with no money movement', () => {
    expect(labels('EMPLOYEE')).toEqual(['Dashboard', 'Customers', 'Applications']);
  });

  it('gives administrators every account and money operation', () => {
    expect(labels('ADMIN')).toEqual([
      'Dashboard',
      'Customers',
      'All Accounts',
      'Applications',
      'Deposit',
      'Withdraw',
      'Transfer',
    ]);
  });

  it('never shows a role a page from another role', () => {
    expect(labels('CUSTOMER')).not.toContain('All Accounts');
    expect(labels('CUSTOMER')).not.toContain('Customers');
    expect(labels('EMPLOYEE')).not.toContain('All Accounts');
    expect(labels('EMPLOYEE')).not.toContain('My Accounts');

    for (const role of USER_ROLES) {
      for (const item of flattenNavigation(NAVIGATION_CONFIG[role])) {
        expect(item.route.startsWith(ROLE_ROOT[role] + '/'), `${role}: ${item.route}`).toBe(true);
      }
    }
  });

  it('nests group children under the group route', () => {
    for (const role of USER_ROLES) {
      for (const group of NAVIGATION_CONFIG[role].filter((item) => item.children?.length)) {
        for (const child of group.children!) {
          expect(child.route.startsWith(group.route + '/')).toBe(true);
        }
      }
    }
  });

  it('uses only icons that exist', () => {
    for (const role of USER_ROLES) {
      const items = [...NAVIGATION_CONFIG[role], ...flattenNavigation(NAVIGATION_CONFIG[role])];
      for (const item of items) {
        expect(ICON_PATHS[item.icon ?? ''], `${role}: ${item.label}`).toBeDefined();
      }
    }
  });

  it('returns no navigation when nobody is signed in', () => {
    expect(getNavigationForRole(null)).toEqual([]);
    expect(getNavigationForRole(undefined)).toEqual([]);
    expect(getNavigationForRole('ADMIN')).toBe(NAVIGATION_CONFIG.ADMIN);
  });
});

// The dashboard routes are not mounted in app.routes.ts until the route guards
// exist, so check the links against them directly, the same way app.routes.spec.ts does.
describe('navigation links and the dashboard routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(dashboardLayoutRoutes),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
  });

  it('has a page for every sidebar link and every role home', async () => {
    const harness = await RouterTestingHarness.create();
    const location = TestBed.inject(Location);
    const session = TestBed.inject(SessionService);
    const http = TestBed.inject(HttpTestingController);

    for (const role of USER_ROLES) {
      // Set the role before opening any of its links.
      session.setUser({ userId: 1, username: 'navigation-test-user', role });

      const urls = [
        ROLE_HOME[role],
        ...flattenNavigation(NAVIGATION_CONFIG[role]).map((item) => item.route),
      ];

      for (const url of urls) {
        await harness.navigateByUrl(url);

        // Customer, employee and admin pages can load data when they render.
        for (const request of http.match(
          (request) =>
            request.method === 'GET' &&
            [
              '/api/accounts',
              '/api/accounts/invitations',
              '/api/v1/bank/customers',
              '/api/v1/bank/accounts',
            ].includes(request.url),
        )) {
          request.flush([]);
        }

        harness.detectChanges();
        expect(location.path(), url).toBe(url);
        expect(harness.routeNativeElement?.querySelector('main h1'), url).not.toBeNull();
      }
    }

    http.verify();
  });
});

import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';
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

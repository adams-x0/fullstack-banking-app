import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { csrfInterceptor } from '../../../../core/interceptors/csrf.interceptor';
import { errorInterceptor } from '../../../../core/interceptors/error.interceptor';
import type { UserRole } from '../../../../core/models/user-role.model';
import { SessionService } from '../../../../core/services/session.service';
import type { AccountResponse } from '../../../accounts/models/account-response.model';
import type { CustomerAccountResponse } from '../../../employee/models/customer-account-response.model';

const CUSTOMERS_URL = '/api/v1/bank/customers';
const CSRF_URL = '/api/auth/csrf';
const EMPLOYEE_URL = APP_ROUTES.employee.applications;
const ADMIN_URL = APP_ROUTES.admin.applications;

const individual: CustomerAccountResponse = {
  userId: 7,
  username: 'jane',
  firstName: 'Jane',
  lastName: 'Doe',
  email: 'jane@example.test',
  role: 'CUSTOMER',
  accountId: 42,
  accountType: 'INDIVIDUAL',
  balance: 0,
  status: 'PENDING',
};

const joint: CustomerAccountResponse = {
  ...individual,
  accountId: 43,
  accountType: 'JOINT',
};

const secondOwner: CustomerAccountResponse = {
  ...joint,
  userId: 8,
  username: 'alex',
  firstName: 'Alex',
  lastName: 'Smith',
  email: 'alex@example.test',
};

function responseFor(
  accountId: number,
  accountType: 'INDIVIDUAL' | 'JOINT',
  status: 'APPROVED' | 'DENIED',
): AccountResponse {
  return {
    accountId,
    accountType,
    status,
    balance: 0,
    appliedAt: '2026-12-18T14:00:00Z',
    reviewedAt: '2026-12-18T15:00:00Z',
    appliedBy: 7,
    reviewedBy: 12,
  };
}

describe('Staff application review', () => {
  let http: HttpTestingController;
  let router: Router;
  let session: SessionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
        provideHttpClientTesting(),
      ],
    });

    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    session = TestBed.inject(SessionService);
  });

  afterEach(() => {
    http.verify();
    session.clear();
  });

  function signIn(role: UserRole): void {
    session.setUser({ userId: 12, username: 'review-test-user', role });
  }

  async function openReview(role: 'EMPLOYEE' | 'ADMIN') {
    signIn(role);
    const url = role === 'EMPLOYEE' ? EMPLOYEE_URL : ADMIN_URL;
    const harness = await RouterTestingHarness.create(url);
    const page = harness.routeNativeElement!;
    const view = page.querySelector<HTMLElement>('app-application-review')!;
    const dialog = view.querySelector<HTMLDialogElement>('dialog')!;

    // Match the existing transaction tests. The test DOM does not need
    // native modal behavior, but the dialog component still tracks open.
    dialog.showModal = () => {
      dialog.open = true;
    };
    dialog.close = () => {
      dialog.open = false;
    };

    return { harness, page, view, dialog };
  }

  function flushQueue(harness: RouterTestingHarness, rows: CustomerAccountResponse[]): void {
    http.expectOne({ method: 'GET', url: CUSTOMERS_URL }).flush(rows);
    harness.detectChanges();
  }

  function flushCsrf(): void {
    http.expectOne({ method: 'GET', url: CSRF_URL }).flush({
      headerName: 'X-CSRF-TOKEN',
      token: 'test-token',
    });
  }

  function actionButton(
    view: HTMLElement,
    action: 'Approve' | 'Deny',
    accountId: number,
  ): HTMLButtonElement {
    return view.querySelector<HTMLButtonElement>(
      `button[aria-label="${action} application ${accountId}"]`,
    )!;
  }

  it('loads only pending accounts and groups repeated rows by account and owner', async () => {
    const { harness, page, view } = await openReview('EMPLOYEE');

    expect(page.matches('app-dashboard-layout')).toBe(true);
    expect(view.querySelector('app-loading-spinner')?.textContent).toContain(
      'Loading pending applications',
    );

    flushQueue(harness, [
      individual,
      joint,
      joint,
      secondOwner,
      { ...individual, accountId: 44, status: 'APPROVED' },
      { ...individual, accountId: null, status: null },
    ]);

    expect(view.querySelectorAll('article')).toHaveLength(2);
    expect(view.textContent).not.toContain('Application #44');

    const jointCard = [...view.querySelectorAll('article')].find((card) =>
      card.textContent?.includes('Application #43'),
    )!;

    expect([...jointCard.querySelectorAll('li')].map((owner) => owner.textContent?.trim())).toEqual(
      ['jane', 'alex'],
    );
    expect(jointCard.textContent).toContain('All joint owners must accept before approval');
  });

  it('cancels the confirmation without sending a write', async () => {
    const { harness, view, dialog } = await openReview('EMPLOYEE');
    flushQueue(harness, [individual]);

    actionButton(view, 'Approve', 42).click();
    harness.detectChanges();
    expect(dialog.open).toBe(true);

    dialog.querySelector<HTMLButtonElement>('button[autofocus]')!.click();
    harness.detectChanges();

    expect(dialog.open).toBe(false);
    expect(actionButton(view, 'Approve', 42).disabled).toBe(false);
    http.expectNone(CSRF_URL);
    http.expectNone((request) => request.method === 'POST');
  });

  it('approves once and reloads the queue after a confirmed result', async () => {
    const { harness, view, dialog } = await openReview('EMPLOYEE');
    flushQueue(harness, [individual, joint]);

    actionButton(view, 'Approve', 42).click();
    harness.detectChanges();
    const confirm = dialog.querySelector<HTMLButtonElement>('.confirm')!;

    // Two rapid confirmation events must still produce a single write.
    confirm.click();
    confirm.click();
    harness.detectChanges();

    expect(actionButton(view, 'Deny', 43).disabled).toBe(true);
    expect(view.textContent).toContain('Saving review decision');

    flushCsrf();
    const post = http.expectOne({
      method: 'POST',
      url: '/api/v1/bank/accounts/42/approve',
    });
    expect(post.request.body).toBeNull();
    expect(post.request.headers.get('X-CSRF-TOKEN')).toBe('test-token');

    post.flush(responseFor(42, 'INDIVIDUAL', 'APPROVED'));
    flushQueue(harness, [{ ...individual, status: 'APPROVED' }, joint]);

    expect(view.textContent).toContain('Application #42 was approved.');
    expect(actionButton(view, 'Approve', 42)).toBeNull();
    expect(actionButton(view, 'Approve', 43).disabled).toBe(false);
    http.expectNone((request) => request.method === 'POST');
  });

  it('lets an admin deny a joint application when only one accepted owner is visible', async () => {
    const { harness, view, dialog } = await openReview('ADMIN');
    expect(router.url).toBe(ADMIN_URL);
    flushQueue(harness, [joint]);

    actionButton(view, 'Deny', 43).click();
    harness.detectChanges();
    dialog.querySelector<HTMLButtonElement>('.confirm')!.click();

    flushCsrf();
    const post = http.expectOne({ method: 'POST', url: '/api/v1/bank/accounts/43/deny' });
    expect(post.request.body).toBeNull();
    post.flush(responseFor(43, 'JOINT', 'DENIED'));

    flushQueue(harness, [{ ...joint, status: 'DENIED' }]);

    expect(view.textContent).toContain('Application #43 was denied.');
    expect(view.textContent).toContain('No pending applications');
  });

  it('shows a rejected joint approval without removing the application or reporting success', async () => {
    const { harness, view, dialog } = await openReview('EMPLOYEE');
    flushQueue(harness, [joint]);

    actionButton(view, 'Approve', 43).click();
    harness.detectChanges();
    dialog.querySelector<HTMLButtonElement>('.confirm')!.click();

    flushCsrf();
    http.expectOne({ method: 'POST', url: '/api/v1/bank/accounts/43/approve' }).flush(
      {
        code: 'BAD_REQUEST',
        message: 'All joint-account owners must accept before approval.',
        fieldErrors: {},
      },
      { status: 400, statusText: 'Bad Request' },
    );
    harness.detectChanges();

    expect(view.querySelector('[role="alert"]')?.textContent).toContain('Approval was refused');
    expect(view.querySelector('[role="alert"]')?.textContent).toContain(
      'check that all owners have accepted',
    );
    expect(view.textContent).not.toContain('was approved');
    expect(actionButton(view, 'Deny', 43).disabled).toBe(false);
    http.expectNone(CUSTOMERS_URL);
    http.expectNone((request) => request.method === 'POST');
  });

  it('requires a queue refresh when a success response cannot confirm the decision', async () => {
    const { harness, view, dialog } = await openReview('EMPLOYEE');
    flushQueue(harness, [individual]);
    expect(view.querySelector('[role="alert"]')).toBeNull();
    actionButton(view, 'Approve', 42).click();
    harness.detectChanges();
    dialog.querySelector<HTMLButtonElement>('.confirm')!.click();

    flushCsrf();
    http
      .expectOne({ method: 'POST', url: '/api/v1/bank/accounts/42/approve' })
      .flush(responseFor(99, 'INDIVIDUAL', 'APPROVED'));
    harness.detectChanges();

    expect(view.querySelector('[role="alert"]')?.textContent).toContain(
      'The decision could not be confirmed',
    );
    expect(view.textContent).not.toContain('was approved');
    expect(actionButton(view, 'Approve', 42).disabled).toBe(true);
    expect(actionButton(view, 'Deny', 42).disabled).toBe(true);

    view.querySelector<HTMLButtonElement>('header button')!.click();
    flushQueue(harness, [individual]);

    expect(actionButton(view, 'Approve', 42).disabled).toBe(false);
    http.expectNone((request) => request.method === 'POST');
  });

  it('shows a failed queue load and supports a read-only retry', async () => {
    const { harness, view } = await openReview('EMPLOYEE');

    http.expectOne(CUSTOMERS_URL).flush('Unavailable', {
      status: 503,
      statusText: 'Service Unavailable',
    });
    harness.detectChanges();

    expect(view.querySelector('[role="alert"]')?.textContent).toContain('temporarily unavailable');
    expect(view.textContent).not.toContain('No pending applications');

    view.querySelector<HTMLButtonElement>('header button')!.click();
    flushQueue(harness, []);

    expect(view.querySelector('[role="alert"]')).toBeNull();
    expect(view.textContent).toContain('No pending applications');
  });

  it.each([EMPLOYEE_URL, ADMIN_URL])('redirects a signed-out visitor from %s', async (url) => {
    session.setUser(null);
    await RouterTestingHarness.create(url);

    expect(router.url.split('?')[0]).toBe(APP_ROUTES.login);
    expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe(url);
    http.expectNone(CUSTOMERS_URL);
  });

  it.each([
    { role: 'CUSTOMER', url: EMPLOYEE_URL },
    { role: 'CUSTOMER', url: ADMIN_URL },
    { role: 'EMPLOYEE', url: ADMIN_URL },
    { role: 'ADMIN', url: EMPLOYEE_URL },
  ] as const)('denies $role at $url without loading staff data', async ({ role, url }) => {
    signIn(role);
    const harness = await RouterTestingHarness.create(url);

    expect(router.url).toBe(APP_ROUTES.accessDenied);
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toBe('Access Denied');
    http.expectNone(CUSTOMERS_URL);
  });
});
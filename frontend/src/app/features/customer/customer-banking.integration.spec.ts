import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { csrfInterceptor } from '../../core/interceptors/csrf.interceptor';
import { errorInterceptor } from '../../core/interceptors/error.interceptor';
import { SessionService } from '../../core/services/session.service';
import { NotificationService } from '../../core/services/notification.service';

const customer = { userId: 7, username: 'sam', role: 'CUSTOMER' } as const;
const individual = {
  accountId: 41,
  accountType: 'INDIVIDUAL',
  status: 'APPROVED',
  balance: 100,
  appliedBy: 7,
  appliedAt: '2026-01-01T12:00:00Z',
};
const joint = { ...individual, accountId: 42, accountType: 'JOINT', balance: 50, appliedBy: 3 };
const pending = { ...individual, accountId: 43, status: 'PENDING' };
const accounts = [individual, joint, joint, pending];
const invitation = {
  accountId: 44,
  applicantId: 3,
  applicantUsername: 'lee',
  ownershipStatus: 'INVITED',
  accountType: 'JOINT',
  accountStatus: 'PENDING',
  invitedAt: individual.appliedAt,
};
const token = { headerName: 'X-CSRF-TOKEN', token: 'test-only' };

describe('customer banking through production routes', () => {
  let http: HttpTestingController;
  let session: SessionService;
  let router: Router;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
    router = TestBed.inject(Router);
  });
  afterEach(() => {
    http.verify();
    session.clear();
  });

  const readAccounts = () => http.expectOne({ method: 'GET', url: '/api/accounts' });
  function dashboardData(balance: number) {
    readAccounts().flush([individual, { ...joint, balance }, { ...joint, balance }, pending]);
    http.expectOne('/api/accounts/invitations').flush([invitation]);
  }
  async function follow(harness: RouterTestingHarness, selector: string, url: string) {
    harness.routeNativeElement!.querySelector<HTMLAnchorElement>(selector)!.click();
    await vi.waitFor(() => expect(router.url).toBe(url));
    harness.detectChanges();
  }

  for (const operation of ['deposit', 'withdraw', 'transfer']) {
    const path = '/customer/transactions/' + operation;
    it(
      operation + ' uses the selected eligible account once and refreshes the dashboard',
      async () => {
        session.setUser(customer);
        const harness = await RouterTestingHarness.create('/customer/dashboard');
        const root = harness.routeNativeElement!;
        dashboardData(50);
        await harness.fixture.whenStable();
        expect(root.querySelector('.metrics dd')?.textContent).toBe('$150.00');
        expect(root.textContent).toContain('Shared balance');
        expect(root.querySelector('app-sidebar a[href="' + path + '"]')).toBeTruthy();
        expect(root.querySelectorAll('app-customer-quick-actions a')).toHaveLength(8);
        await follow(harness, 'app-customer-quick-actions a[href="' + path + '"]', path);
        readAccounts().flush(accounts);
        harness.detectChanges();
        const select = root.querySelector<HTMLSelectElement>('#tx-account')!;
        expect(Array.from(select.options, (option) => option.value)).toEqual(['', '41', '42']);
        expect(select.value).toBe('');
        select.value = '42';
        select.dispatchEvent(new Event('change'));
        const input = root.querySelector<HTMLInputElement>('#tx-amount')!;
        input.value = '5.25';
        input.dispatchEvent(new Event('input'));
        const dialog = root.querySelector('app-account-transaction dialog')!;
        Object.assign(dialog, {
          showModal: () => dialog.setAttribute('open', ''),
          close: () => dialog.removeAttribute('open'),
        });
        const review = () => {
          root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
          harness.detectChanges();
        };
        if (operation === 'transfer') {
          const destination = root.querySelector<HTMLInputElement>('#tx-destination')!;
          for (const id of ['', 'abc', '42', '999']) {
            destination.value = id;
            destination.dispatchEvent(new Event('input'));
            review();
            if (id !== '999') expect(dialog.hasAttribute('open')).toBe(false);
          }
          expect(dialog.textContent).toContain('from account 42 to account 999');
        } else review();
        dialog.querySelector<HTMLButtonElement>('button[autofocus]')!.click();
        harness.detectChanges();
        http.expectNone((req) => req.method === 'POST' || req.url === '/api/auth/csrf');
        expect(root.querySelector('app-success-message')).toBeNull();
        review();
        const confirm = dialog.querySelector<HTMLButtonElement>('.confirm')!;
        confirm.click();
        confirm.click();
        harness.detectChanges();
        http.expectOne('/api/auth/csrf').flush(token);
        const write = http.expectOne({
          method: 'POST',
          url:
            operation === 'transfer' ? '/api/accounts/transfer' : '/api/accounts/42/' + operation,
        });
        expect(write.request.headers.get(token.headerName)).toBe(token.token);
        expect(write.request.body).toEqual(
          operation === 'transfer'
            ? { sourceAccountId: 42, destinationAccountId: 999, amount: 5.25 }
            : { amount: 5.25 },
        );
        const balance = operation === 'deposit' ? 55.25 : 44.75;
        write.flush({ ...joint, balance });
        if (operation === 'transfer')
          readAccounts().flush([individual, { ...joint, balance }, pending]);
        harness.detectChanges();
        expect(root.querySelector('#tx-balance')?.textContent).toContain('$' + balance);
        expect(root.querySelector('app-success-message')).toBeTruthy();
        http.expectNone('/api/accounts');
        await follow(
          harness,
          'app-account-transaction a[href="/customer/dashboard"]',
          '/customer/dashboard',
        );
        dashboardData(balance);
        await harness.fixture.whenStable();
        expect(root.querySelector('.metrics dd')?.textContent).toBe('$' + (100 + balance));
        expect(root.querySelector('#applications + strong')?.textContent).toBe('1');
        expect(root.querySelector('#invitations + strong')?.textContent).toBe('1');
      },
    );

    it.each(['/customer/accounts', '/customer/accounts/42'])(
      operation + ' preselects the joint account from %s',
      async (url) => {
        session.setUser(customer);
        const harness = await RouterTestingHarness.create(url);
        if (url.endsWith('/42')) http.expectOne('/api/accounts/42').flush(joint);
        else readAccounts().flush(accounts);
        harness.detectChanges();
        const destination = path + '?accountId=42';
        await follow(harness, 'main a[href="' + destination + '"]', destination);
        readAccounts().flush(accounts);
        harness.detectChanges();
        expect(
          harness.routeNativeElement?.querySelector<HTMLSelectElement>('#tx-account')?.value,
        ).toBe('42');
      },
    );

    it(
      operation + ' opens from the sidebar without a source and handles an empty list',
      async () => {
        session.setUser(customer);
        const harness = await RouterTestingHarness.create('/customer/dashboard');
        dashboardData(50);
        await harness.fixture.whenStable();
        const root = harness.routeNativeElement!;
        const group = Array.from(root.querySelectorAll('app-sidebar button')).find((button) =>
          button.textContent.includes('Transactions'),
        ) as HTMLButtonElement;
        group.click();
        harness.detectChanges();
        await follow(harness, 'app-sidebar a[href="' + path + '"]', path);
        expect(root.querySelector('app-account-transaction app-loading-spinner')).toBeTruthy();
        readAccounts().flush([]);
        harness.detectChanges();
        expect(root.textContent).toContain('No eligible accounts');
        expect(root.querySelector('form, app-sidebar a[href*="/transactions/"]')).toBeNull();
      },
    );

    it(operation + ' restores a protected deep link with one session check', async () => {
      const loading = RouterTestingHarness.create(path + '?accountId=42');
      await vi.waitFor(() => http.expectOne('/api/auth/me').flush(customer));
      http.expectOne('/api/auth/csrf').flush(token);
      const harness = await loading;
      readAccounts().flush(accounts);
      harness.detectChanges();
      expect(
        harness.routeNativeElement?.querySelector<HTMLSelectElement>('#tx-account')?.value,
      ).toBe('42');
    });
    it.each(['EMPLOYEE', 'ADMIN'] as const)(
      operation + ' denies %s before loading any account',
      async (role) => {
        session.setUser({ ...customer, role });
        await RouterTestingHarness.create(path);
        expect(router.url).toBe('/access-denied');
      },
    );
    it(operation + ' preserves the signed-out destination', async () => {
      session.clear();
      await RouterTestingHarness.create(path + '?accountId=42');
      expect(router.parseUrl(router.url).queryParams['returnUrl']).toBe(path + '?accountId=42');
      expect(router.url).toMatch(/^\/login\?/);
    });
  }
  it('clears protected transaction content on session expiration', async () => {
    session.setUser(customer);
    const harness = await RouterTestingHarness.create('/customer/transactions/deposit');
    readAccounts().flush(
      { code: 'AUTHENTICATION_REQUIRED', message: 'Unauthorized', fieldErrors: {} },
      { status: 401, statusText: 'Unauthorized' },
    );
    await harness.fixture.whenStable();
    expect(router.url).toMatch(/^\/login\?/);
    expect(harness.routeNativeElement?.querySelector('#tx-account')).toBeNull();
    expect(TestBed.inject(NotificationService).error()).toContain('expired');
  });
});

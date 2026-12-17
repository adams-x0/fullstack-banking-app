import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../../../app.routes';
import { errorInterceptor } from '../../../../core/interceptors/error.interceptor';
import { SessionService } from '../../../../core/services/session.service';
import { ApplicationStatus } from './application-status';

const customer = { userId: 7, username: 'sam', role: 'CUSTOMER' } as const;
const row = {
  accountId: 101,
  accountType: 'INDIVIDUAL',
  status: 'PENDING',
  appliedBy: 7,
  appliedAt: '2026-12-01T12:00:00',
  reviewedAt: null,
  balance: 100,
};
const url = '/api/accounts';
describe('ApplicationStatus', () => {
  let http: HttpTestingController;
  let session: SessionService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
    session.setUser(customer);
  });
  afterEach(() => http.verify());

  function setup() {
    const fixture = TestBed.createComponent(ApplicationStatus);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    return { fixture, root };
  }

  it('shows each account once with its current status and review data, without balances', async () => {
    const { fixture, root } = setup();
    expect(root.querySelector('app-loading-spinner')).toBeTruthy();
    http
      .expectOne({ method: 'GET', url })
      .flush([
        row,
        row,
        {
          ...row,
          accountId: 102,
          accountType: 'JOINT',
          appliedBy: 8,
          status: 'APPROVED',
          reviewedAt: '2026-12-03T12:00:00',
        },
        { ...row, accountId: 103, status: 'DENIED' },
        { ...row, accountId: 104, status: 'CANCELLED' },
        { ...row, accountId: 105, status: 'UNRECOGNIZED', appliedAt: 'invalid' },
      ]);
    await fixture.whenStable();
    const cards = root.querySelectorAll('article');
    expect(cards).toHaveLength(5);
    expect(
      Array.from(cards, (card) =>
        card.querySelector('app-account-status-badge')?.textContent?.trim(),
      ),
    ).toEqual(['Pending', 'Approved', 'Denied', 'Cancelled', 'Unknown status']);
    expect(cards[0].textContent).toContain('Dec 1, 2026');
    expect(cards[0].textContent).not.toContain('Reviewed');
    expect(cards[1].textContent).toContain('Joint owner');
    expect(cards[1].textContent).toContain('Dec 3, 2026');
    expect(cards[1].querySelector('a')?.getAttribute('href')).toBe('/customer/accounts/102');
    expect(cards[4].textContent).toContain('Not available');
    expect(root.textContent).not.toContain('$100');
  });

  it('opens the pending filter on a protected deep link and resets without another request', async () => {
    const harness = await RouterTestingHarness.create('/customer/applications?status=PENDING');
    http.expectOne(url).flush([row, { ...row, accountId: 102, status: 'APPROVED' }]);
    await harness.fixture.whenStable();
    const root = harness.routeNativeElement!;
    expect(root.querySelectorAll('article')).toHaveLength(1);
    expect(root.querySelector('article')?.textContent).toContain('Pending');
    root.querySelector<HTMLButtonElement>('button.reset')!.click();
    await harness.fixture.whenStable();
    expect(root.querySelectorAll('article')).toHaveLength(2);
    const search = root.querySelector<HTMLInputElement>('input.search')!;
    search.value = '999';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await harness.fixture.whenStable();
    expect(root.textContent).toContain('No matching applications');
  });

  it('retries failed reads and refreshes when status changes', async () => {
    const { fixture, root } = setup();
    http.expectOne(url).flush('internal details', { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(root.textContent).not.toContain('internal details');
    expect(root.textContent).not.toContain('No applications yet');
    root.querySelector('button')!.click();
    fixture.detectChanges();
    http.expectOne(url).flush([row]);
    await fixture.whenStable();
    expect(root.querySelector('article')?.textContent).toContain('Pending');
    root.querySelector('header button')!.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    http.expectOne(url).flush([{ ...row, status: 'APPROVED' }]);
    await fixture.whenStable();
    expect(root.querySelector('article')?.textContent).toContain('Approved');
  });

  it('clears data on logout and cancels a previous customer read', async () => {
    const { fixture, root } = setup();
    const previous = http.expectOne(url);
    session.setUser({ ...customer, userId: 8 });
    fixture.detectChanges();
    expect(previous.cancelled).toBe(true);
    http.expectOne(url).flush([row]);
    await fixture.whenStable();
    expect(root.querySelector('article')).toBeTruthy();
    session.clear();
    fixture.detectChanges();
    expect(root.querySelector('article')).toBeNull();
  });

  it.each(['EMPLOYEE', 'ADMIN'] as const)(
    'denies %s access without requesting accounts',
    async (role) => {
      session.setUser({ ...customer, role });
      await RouterTestingHarness.create('/customer/applications');
      expect(TestBed.inject(Router).url.split('?')[0]).toBe('/access-denied');
      http.expectNone(url);
    },
  );
});

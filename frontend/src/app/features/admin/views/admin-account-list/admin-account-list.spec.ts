import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, type Observable } from 'rxjs';
import { ApiError } from '../../../../core/models/api-error.model';
import type { SessionUser } from '../../../../core/models/session-user.model';
import { SessionService } from '../../../../core/services/session.service';
import type { Account } from '../../../accounts/models/account.model';
import { AccountService } from '../../../accounts/services/account.service';
import { adminAccountsRoutes } from '../../admin-accounts.routes';
import {
  AdminAccountService,
  type AdminAccountOptions,
} from '../../services/admin-account.service';

const ADMIN: SessionUser = { userId: 1, username: 'admin', role: 'ADMIN' };

function account(changes: Partial<Account> = {}): Account {
  return {
    id: '1001',
    type: 'INDIVIDUAL',
    status: 'APPROVED',
    balanceCents: 0,
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    ownership: { appliedByUserId: 42, reviewedByUserId: 3 },
    ...changes,
  };
}

const ACCOUNTS = [
  account({ id: '1001' }),
  account({
    id: '2002',
    type: 'JOINT',
    balanceCents: 2500,
    ownership: { appliedByUserId: 77, reviewedByUserId: 3 },
  }),
  account({
    id: '3003',
    status: 'PENDING',
    reviewedAt: null,
    ownership: { appliedByUserId: 8, reviewedByUserId: null },
  }),
  account({ id: '4004', status: 'DENIED' }),
  account({ id: '5005', status: 'CANCELLED' }),
];

describe('AdminAccountList', () => {
  let loads: Subject<Account[]>[];
  let getAccounts: ReturnType<
    typeof vi.fn<(options?: AdminAccountOptions) => Observable<Account[]>>
  >;
  let user: ReturnType<typeof signal<SessionUser | null>>;

  async function setup(signedIn: SessionUser | null = ADMIN) {
    loads = [];
    user = signal<SessionUser | null>(signedIn);
    getAccounts = vi.fn(() => {
      const load = new Subject<Account[]>();
      loads.push(load);
      return load;
    });
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin/accounts', children: adminAccountsRoutes }]),
        { provide: AdminAccountService, useValue: { getAccounts } },
        // The admin page must never fall back to the customer service.
        { provide: AccountService, useValue: {} },
        { provide: SessionService, useValue: { user } },
      ],
    });
    const harness = await RouterTestingHarness.create('/admin/accounts');
    const root = harness.routeNativeElement!;
    const render = () => harness.detectChanges();
    const $ = <T extends Element = HTMLElement>(selector: string) =>
      root.querySelector<T>(selector);
    return {
      root,
      $,
      render,
      load(accounts: Account[] = ACCOUNTS) {
        loads.at(-1)!.next(accounts);
        loads.at(-1)!.complete();
        render();
      },
      fail(error: unknown) {
        loads.at(-1)!.error(error);
        render();
      },
      ids: () =>
        Array.from(root.querySelectorAll('.account-list > li')).map((item) =>
          item.querySelector('a')!.getAttribute('href')!.split('/').at(-1),
        ),
      item: (id: string) =>
        Array.from(root.querySelectorAll<HTMLElement>('.account-list > li')).find((item) =>
          item.querySelector(`a[href="/admin/accounts/${id}"]`),
        )!,
      select(selector: string, value: string) {
        const control = $<HTMLSelectElement>(selector)!;
        control.value = value;
        control.dispatchEvent(new Event('change'));
        render();
      },
      text: () => root.textContent!.replace(/\s+/g, ' '),
    };
  }

  it('loads every account from the admin service while showing a spinner', async () => {
    const page = await setup();
    expect(getAccounts).toHaveBeenCalledTimes(1);
    expect(getAccounts).toHaveBeenCalledWith({ handleErrorInline: true });
    expect(page.$('app-loading-spinner')).not.toBeNull();
    page.load();
    expect(page.$('app-loading-spinner')).toBeNull();
    expect(page.ids()).toEqual(['1001', '2002', '3003', '4004', '5005']);
  });

  it('shows every account whoever owns it, with status, applicant and a details link', async () => {
    const page = await setup();
    page.load();
    const joint = page.item('2002');
    expect(joint.querySelector('app-account-card')).not.toBeNull();
    expect(joint.textContent).toContain('$25.00');
    expect(joint.querySelector('.owner')?.textContent).toContain('Applied by user #77');
    expect(page.item('5005').textContent).toContain('Cancelled');
    expect(page.item('3003').textContent).toContain('Pending');
  });

  it('marks only PENDING or APPROVED accounts with a $0.00 balance as eligible', async () => {
    const page = await setup();
    page.load();
    const eligible = page.ids().filter((id) => page.item(id!).querySelector('.cancellable'));
    expect(eligible).toEqual(['1001', '3003']);
  });

  it('filters by status and type in the browser without another request', async () => {
    const page = await setup();
    page.load();
    page.select('select.status', 'CANCELLED');
    expect(page.ids()).toEqual(['5005']);
    page.select('select.status', 'ALL');
    page.select('select.type', 'JOINT');
    expect(page.ids()).toEqual(['2002']);
    expect(getAccounts).toHaveBeenCalledTimes(1);
  });

  it('says when no account matches and resets the filters on request', async () => {
    const page = await setup();
    page.load([account({ id: '1001' })]);
    page.select('select.status', 'DENIED');
    expect(page.ids()).toEqual([]);
    expect(page.$('.no-matches')?.textContent).toContain('No Matching Accounts');
    page.$<HTMLButtonElement>('.no-matches button')!.click();
    page.render();
    expect(page.ids()).toEqual(['1001']);
  });

  it('shows an empty state when the bank has no accounts', async () => {
    const page = await setup();
    page.load([]);
    expect(page.text()).toContain('No Bank Accounts');
    expect(page.$('app-account-filters')).toBeNull();
  });

  it('shows a failed load as an error, never as "no accounts", and retries on request', async () => {
    const page = await setup();
    page.fail(new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server.'));
    expect(page.text()).toContain('Unable to reach the server.');
    expect(page.text()).not.toContain('No Bank Accounts');
    page.$<HTMLButtonElement>('.retry')!.click();
    page.render();
    expect(getAccounts).toHaveBeenCalledTimes(2);
    page.load();
    expect(page.ids()).toHaveLength(5);
  });

  it('refreshes on request and ignores repeated clicks while loading', async () => {
    const page = await setup();
    page.load();
    page.$<HTMLButtonElement>('.refresh')!.click();
    page.render();
    expect(page.$<HTMLButtonElement>('.refresh')!.disabled).toBe(true);
    page.$<HTMLButtonElement>('.refresh')!.click();
    expect(getAccounts).toHaveBeenCalledTimes(2);
    page.load([account({ id: '9009' })]);
    expect(page.ids()).toEqual(['9009']);
  });

  it('drops the accounts when the admin signs out and ignores the late answer', async () => {
    const page = await setup();
    user.set(null);
    page.render();
    page.load();
    expect(page.ids()).toEqual([]);
    expect(getAccounts).toHaveBeenCalledTimes(1);
  });

  it('does not request anything for a session that is not ADMIN', async () => {
    await setup({ userId: 7, username: 'sam', role: 'CUSTOMER' });
    expect(getAccounts).not.toHaveBeenCalled();
  });
});

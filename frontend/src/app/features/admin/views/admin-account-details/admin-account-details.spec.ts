import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ConfirmationDialog } from '../../../../shared/components/confirmation-dialog/confirmation-dialog';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, type Observable } from 'rxjs';
import { ApiError } from '../../../../core/models/api-error.model';
import type { SessionUser } from '../../../../core/models/session-user.model';
import { SessionService } from '../../../../core/services/session.service';
import type { Account } from '../../../accounts/models/account.model';
import { adminAccountsRoutes } from '../../admin-accounts.routes';
import {
  AdminAccountService,
  type AdminAccountOptions,
} from '../../services/admin-account.service';
import { CANCELLATION_MESSAGES } from '../../utils/account-cancellation.utils';

const ADMIN: SessionUser = { userId: 1, username: 'admin', role: 'ADMIN' };

function account(changes: Partial<Account> = {}): Account {
  return {
    id: '1001',
    type: 'INDIVIDUAL',
    status: 'APPROVED',
    balanceCents: 0,
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    // A customer owns this account; the admin does not.
    ownership: { appliedByUserId: 42, reviewedByUserId: 3 },
    ...changes,
  };
}

type Call = (id: string, options?: AdminAccountOptions) => Observable<Account>;

describe('AdminAccountDetails', () => {
  let loads: Subject<Account>[];
  let cancels: Subject<Account>[];
  let getAccount: ReturnType<typeof vi.fn<Call>>;
  let cancelAccount: ReturnType<typeof vi.fn<Call>>;
  let user: ReturnType<typeof signal<SessionUser | null>>;

  async function setup(url = '/admin/accounts/1001') {
    loads = [];
    cancels = [];
    user = signal<SessionUser | null>(ADMIN);
    const pending = (list: Subject<Account>[]) => () => {
      const response = new Subject<Account>();
      list.push(response);
      return response;
    };
    getAccount = vi.fn<Call>(pending(loads));
    cancelAccount = vi.fn<Call>(pending(cancels));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin/accounts', children: adminAccountsRoutes }]),
        { provide: AdminAccountService, useValue: { getAccount, cancelAccount } },
        { provide: SessionService, useValue: { user } },
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    const root = harness.routeNativeElement!;

    // The test browser has no real modal dialogs.
    const dialog = root.querySelector('dialog')!;
    dialog.showModal = () => {
      dialog.open = true;
    };
    dialog.close = () => {
      dialog.open = false;
    };

    const render = () => harness.detectChanges();
    const $ = <T extends Element = HTMLElement>(selector: string) =>
      root.querySelector<T>(selector);
    const settle = (list: Subject<Account>[], value: Account) => {
      list.at(-1)!.next(value);
      list.at(-1)!.complete();
      render();
    };
    return {
      harness,
      $,
      render,
      load: (value: Account = account()) => settle(loads, value),
      failLoad(error: unknown) {
        loads.at(-1)!.error(error);
        render();
      },
      answer: (value: Account) => settle(cancels, value),
      failCancel(error: unknown) {
        cancels.at(-1)!.error(error);
        render();
      },
      cancelButton: () => $<HTMLButtonElement>('.cancel-account'),
      askToCancel() {
        $<HTMLButtonElement>('.cancel-account')!.click();
        render();
      },
      confirm() {
        $<HTMLButtonElement>('dialog .confirm')!.click();
        render();
      },
      decline() {
        $<HTMLButtonElement>('dialog [autofocus]')!.click();
        render();
      },
      refresh() {
        $<HTMLButtonElement>('.refresh')!.click();
        render();
      },
      dialogOpen: () => dialog.open,
      dialogText: () => dialog.textContent!.replace(/\s+/g, ' '),
      text: () => root.textContent!.replace(/\s+/g, ' '),
    };
  }

  describe('loading', () => {
    it('loads the account in the URL from the admin service', async () => {
      const page = await setup();
      expect(getAccount).toHaveBeenCalledWith('1001', { handleErrorInline: true });
      expect(page.$('app-loading-spinner')).not.toBeNull();
      page.load();
      expect(page.$('app-account-card')).not.toBeNull();
    });

    it('shows the review details and applicant for an account the admin does not own', async () => {
      const page = await setup();
      page.load(account({ type: 'JOINT' }));
      expect(page.$('.applied-by')?.textContent).toContain('User #42');
      expect(page.$('.reviewed-by')?.textContent).toContain('User #3');
      expect(page.text()).toContain('Joint');
    });

    it('says when a pending account has not been reviewed', async () => {
      const page = await setup();
      page.load(
        account({
          status: 'PENDING',
          reviewedAt: null,
          ownership: { appliedByUserId: 42, reviewedByUserId: null },
        }),
      );
      expect(page.$('.reviewed-by')?.textContent).toContain('Not reviewed');
    });

    it.each(['abc', '0', '-5'])(
      'treats /admin/accounts/%s as an invalid link without a request',
      async (id) => {
        const page = await setup(`/admin/accounts/${id}`);
        expect(getAccount).not.toHaveBeenCalled();
        expect(page.text()).toContain('Invalid Account Link');
      },
    );

    it('shows a 404 as not found', async () => {
      const page = await setup();
      page.failLoad(new ApiError(404, 'NOT_FOUND', 'Account not found'));
      expect(page.text()).toContain('Account Not Found');
      expect(page.cancelButton()).toBeNull();
    });

    it('shows a network error with a working retry', async () => {
      const page = await setup();
      page.failLoad(new ApiError(0, 'NETWORK_ERROR', 'Unable to reach the server.'));
      expect(page.text()).toContain('Unable to reach the server.');
      page.$<HTMLButtonElement>('.retry')!.click();
      page.render();
      expect(getAccount).toHaveBeenCalledTimes(2);
      page.load();
      expect(page.$('app-account-card')).not.toBeNull();
    });

    it('loads the new account when only the ID in the URL changes', async () => {
      const page = await setup();
      page.load();
      await page.harness.navigateByUrl('/admin/accounts/2002');
      expect(getAccount).toHaveBeenLastCalledWith('2002', { handleErrorInline: true });
    });
  });

  describe('eligibility', () => {
    it.each(['PENDING', 'APPROVED'] as const)(
      'offers cancellation for a %s account at $0.00',
      async (status) => {
        const page = await setup();
        page.load(account({ status }));
        expect(page.cancelButton()).not.toBeNull();
      },
    );

    it.each([
      [account({ status: 'CANCELLED' }), CANCELLATION_MESSAGES.cancelled],
      [account({ status: 'DENIED' }), CANCELLATION_MESSAGES.denied],
      [account({ balanceCents: 1 }), 'Current balance: $0.01'],
      [account({ balanceCents: null }), CANCELLATION_MESSAGES.unknownBalance],
    ])('does not offer cancellation and says why (%#)', async (candidate, reason) => {
      const page = await setup();
      page.load(candidate);
      expect(page.cancelButton()).toBeNull();
      expect(page.$('.cancel-reason')?.textContent).toContain(reason);
    });
  });

  describe('cancellation', () => {
    it('asks for confirmation first and sends nothing when the admin declines', async () => {
      const page = await setup();
      page.load();
      page.askToCancel();
      expect(page.dialogOpen()).toBe(true);
      expect(page.dialogText()).toContain('Cancel account 1001?');
      expect(page.dialogText()).toContain('cannot be undone');
      expect(cancelAccount).not.toHaveBeenCalled();
      page.decline();
      expect(page.dialogOpen()).toBe(false);
      expect(cancelAccount).not.toHaveBeenCalled();
    });

    it('sends one request on confirm and disables the button while it runs', async () => {
      const page = await setup();
      page.load();
      page.askToCancel();
      page.confirm();
      page.confirm();
      expect(cancelAccount).toHaveBeenCalledTimes(1);
      expect(cancelAccount).toHaveBeenCalledWith('1001', { handleErrorInline: true });
      expect(page.cancelButton()!.disabled).toBe(true);
      expect(page.cancelButton()!.textContent).toContain('Cancelling');
      page.cancelButton()!.click();
      page.render();
      expect(page.dialogOpen()).toBe(false);
      expect(cancelAccount).toHaveBeenCalledTimes(1);
    });

    it('shows the status the server returned, keeps the review details, and reloads', async () => {
      const page = await setup();
      page.load();
      page.askToCancel();
      page.confirm();
      page.answer(account({ status: 'CANCELLED' }));
      expect(page.text()).toContain('Account 1001 is now Cancelled.');
      expect(page.$('.reviewed-by')?.textContent).toContain('User #3');
      expect(page.cancelButton()).toBeNull();
      expect(page.$('.cancel-reason')?.textContent).toContain(CANCELLATION_MESSAGES.cancelled);
      expect(getAccount).toHaveBeenCalledTimes(2);
      page.load(account({ status: 'CANCELLED' }));
      expect(page.text()).toContain('Account 1001 is now Cancelled.');
    });

    it('sends only one request even if the confirmation fires twice', async () => {
      const page = await setup();
      page.load();
      page.askToCancel();
      const dialog = page.harness.fixture.debugElement.query(By.directive(ConfirmationDialog))
        .componentInstance as ConfirmationDialog;
      dialog.confirmed.emit();
      dialog.confirmed.emit();
      page.render();
      expect(cancelAccount).toHaveBeenCalledTimes(1);
    });

    it('reports the status the server returned, not an assumed one', async () => {
      const page = await setup();
      page.load();
      page.askToCancel();
      page.confirm();
      page.answer(account({ status: 'APPROVED' }));
      expect(page.text()).toContain('Account 1001 is now Approved.');
      expect(page.text()).not.toContain('Account cancelled');
      expect(page.text()).not.toContain('is now Cancelled');
    });

    it('reports a 400 as a refusal and reloads the current account', async () => {
      const page = await setup();
      page.load();
      page.askToCancel();
      page.confirm();
      page.failCancel(new ApiError(400, 'BAD_REQUEST', 'x'));
      expect(page.text()).toContain('The bank did not cancel account 1001');
      expect(getAccount).toHaveBeenCalledTimes(2);
      page.load(account({ balanceCents: 4000 }));
      expect(page.cancelButton()).toBeNull();
      expect(page.text()).toContain('Current balance: $40.00');
      expect(cancelAccount).toHaveBeenCalledTimes(1);
    });

    it('reports a 404 as an account that no longer exists', async () => {
      const page = await setup();
      page.load();
      page.askToCancel();
      page.confirm();
      page.failCancel(new ApiError(404, 'NOT_FOUND', 'x'));
      expect(page.text()).toContain('Account 1001 no longer exists. Nothing was cancelled.');
      page.failLoad(new ApiError(404, 'NOT_FOUND', 'x'));
      expect(page.text()).toContain('Account Not Found');
    });

    it('shows the server message for a 403', async () => {
      const page = await setup();
      page.load();
      page.askToCancel();
      page.confirm();
      page.failCancel(new ApiError(403, 'FORBIDDEN', 'You do not have permission to do that.'));
      expect(page.text()).toContain('You do not have permission to do that.');
    });

    it.each([
      ['a network error', new ApiError(0, 'NETWORK_ERROR', 'x')],
      ['a server error', new ApiError(503, 'UNKNOWN_ERROR', 'x')],
      ['an unreadable answer', new ApiError(502, 'INVALID_RESPONSE', 'x')],
    ])('after %s, blocks cancellation until the admin refreshes', async (_label, error) => {
      const page = await setup();
      page.load();
      page.askToCancel();
      page.confirm();
      page.failCancel(error);
      expect(page.text()).toContain("We couldn't confirm whether account 1001 was cancelled");
      expect(page.cancelButton()!.disabled).toBe(true);
      expect(getAccount).toHaveBeenCalledTimes(1);
      page.cancelButton()!.click();
      page.render();
      expect(page.dialogOpen()).toBe(false);

      page.refresh();
      page.load(account({ status: 'CANCELLED' }));
      expect(page.text()).not.toContain("We couldn't confirm");
      expect(page.$('.cancel-reason')?.textContent).toContain(CANCELLATION_MESSAGES.cancelled);
      expect(cancelAccount).toHaveBeenCalledTimes(1);
    });

    it('ignores a late answer after the admin signs out', async () => {
      const page = await setup();
      page.load();
      page.askToCancel();
      page.confirm();
      user.set(null);
      page.render();
      expect(page.text()).not.toContain('Account 1001');
      expect(cancelAccount).toHaveBeenCalledTimes(1);
    });
  });
});

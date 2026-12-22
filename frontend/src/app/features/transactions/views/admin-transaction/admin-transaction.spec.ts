import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, type Observable } from 'rxjs';
import { ApiError } from '../../../../core/models/api-error.model';
import type { SessionUser } from '../../../../core/models/session-user.model';
import { SessionService } from '../../../../core/services/session.service';
import type { Account } from '../../../accounts/models/account.model';
import type {
  AmountInput,
  TransactionOptions,
  TransferInput,
} from '../../models/transaction.model';
import { AdminTransactionService } from '../../services/admin-transaction.service';
import { adminTransactionsRoutes } from '../../transactions.routes';

const ADMIN: SessionUser = { userId: 1, username: 'admin', role: 'ADMIN' };

function account(changes: Partial<Account> = {}): Account {
  return {
    id: '1001',
    type: 'INDIVIDUAL',
    status: 'APPROVED',
    balanceCents: 750000,
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    // Customers own these accounts; the admin owns none of them.
    ownership: { appliedByUserId: 42, reviewedByUserId: 3 },
    ...changes,
  };
}

const ACCOUNTS = [
  account({ id: '1001', balanceCents: 750000 }),
  account({
    id: '2002',
    type: 'JOINT',
    balanceCents: 2500,
    ownership: { appliedByUserId: 77, reviewedByUserId: 3 },
  }),
  account({ id: '3003', status: 'PENDING', balanceCents: 0 }),
  account({ id: '4004', status: 'DENIED', balanceCents: 0 }),
  account({ id: '5005', status: 'CANCELLED', balanceCents: 0 }),
];

type Send<T> = (input: T, options?: TransactionOptions) => Observable<Account>;

describe('AdminTransaction', () => {
  let loads: Subject<Account[]>[];
  let sends: Subject<Account>[];
  let getAccounts: ReturnType<
    typeof vi.fn<(options?: TransactionOptions) => Observable<Account[]>>
  >;
  let deposit: ReturnType<typeof vi.fn<Send<AmountInput>>>;
  let withdraw: ReturnType<typeof vi.fn<Send<AmountInput>>>;
  let transfer: ReturnType<typeof vi.fn<Send<TransferInput>>>;
  let user: ReturnType<typeof signal<SessionUser | null>>;

  async function setup(url = '/admin/transactions/deposit') {
    loads = [];
    sends = [];
    user = signal<SessionUser | null>(ADMIN);
    getAccounts = vi.fn(() => {
      const load = new Subject<Account[]>();
      loads.push(load);
      return load;
    });
    const send = () => {
      const response = new Subject<Account>();
      sends.push(response);
      return response;
    };
    deposit = vi.fn<Send<AmountInput>>(send);
    withdraw = vi.fn<Send<AmountInput>>(send);
    transfer = vi.fn<Send<TransferInput>>(send);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'admin/transactions', children: adminTransactionsRoutes }]),
        {
          provide: AdminTransactionService,
          useValue: { getAccounts, deposit, withdraw, transfer },
        },
        { provide: SessionService, useValue: { user } },
      ],
    });
    const harness = await RouterTestingHarness.create(url);
    const root = harness.routeNativeElement!;

    // The test browser has no real modal dialogs.
    const dialog = root.querySelector('dialog');
    if (dialog) {
      dialog.showModal = () => {
        dialog.open = true;
      };
      dialog.close = () => {
        dialog.open = false;
      };
    }

    const render = () => harness.detectChanges();
    const $ = <T extends Element = HTMLElement>(selector: string) =>
      root.querySelector<T>(selector);
    const pick = (selector: string, id: string) => {
      const select = $<HTMLSelectElement>(selector)!;
      select.value = id;
      select.dispatchEvent(new Event('change'));
      render();
    };
    return {
      root,
      $,
      render,
      loadAccounts(accounts: Account[] = ACCOUNTS) {
        loads.at(-1)!.next(accounts);
        loads.at(-1)!.complete();
        render();
      },
      failAccounts() {
        loads.at(-1)!.error(new ApiError(500, 'UNKNOWN_ERROR', 'x'));
        render();
      },
      source: (id: string) => pick('#admin-tx-source', id),
      destination: (id: string) => pick('#admin-tx-destination', id),
      type(amount: string) {
        const input = $<HTMLInputElement>('#admin-tx-amount')!;
        input.value = amount;
        input.dispatchEvent(new Event('input'));
        render();
      },
      review() {
        $('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
        render();
      },
      confirm() {
        $<HTMLButtonElement>('dialog .confirm')!.click();
        render();
      },
      cancel() {
        $<HTMLButtonElement>('dialog [autofocus]')!.click();
        render();
      },
      answer(value: Account) {
        sends.at(-1)!.next(value);
        sends.at(-1)!.complete();
        render();
      },
      fail(error: unknown) {
        sends.at(-1)!.error(error);
        render();
      },
      options: (selector = '#admin-tx-source') =>
        Array.from(root.querySelectorAll<HTMLOptionElement>(`${selector} option`))
          .filter((option) => option.value)
          .map((option) => option.value),
      errors: (field: string) => $(`#admin-tx-${field}-errors`)?.textContent ?? '',
      dialogOpen: () => $<HTMLDialogElement>('dialog')!.open,
      dialogText: () => $('dialog')!.textContent!.replace(/\s+/g, ' '),
      submitButton: () => $<HTMLButtonElement>('button[type="submit"]')!,
      text: () => root.textContent!.replace(/\s+/g, ' '),
    };
  }

  describe('accounts', () => {
    it('offers every APPROVED account, whoever owns it, and nothing else', async () => {
      const page = await setup();
      expect(getAccounts).toHaveBeenCalledTimes(1);
      expect(getAccounts).toHaveBeenCalledWith({ handleErrorInline: true });
      page.loadAccounts();
      expect(page.$('h1')?.textContent).toBe('Deposit to an account');
      expect(page.options()).toEqual(['1001', '2002']);
      expect(page.$('#admin-tx-destination')).toBeNull();
      page.source('2002');
      expect(page.$('#admin-tx-source-balance')?.textContent?.trim()).toBe(
        'Current balance: $25.00',
      );
    });

    it('preselects the account from the link, or explains why it cannot', async () => {
      let page = await setup('/admin/transactions/withdraw?accountId=2002');
      page.loadAccounts();
      expect(page.$<HTMLSelectElement>('#admin-tx-source')!.value).toBe('2002');
      TestBed.resetTestingModule();
      page = await setup('/admin/transactions/withdraw?accountId=3003');
      page.loadAccounts();
      expect(page.$<HTMLSelectElement>('#admin-tx-source')!.value).toBe('');
      expect(page.$('.requested-problem')?.textContent).toContain(
        "Account 3003 can't be used for this withdrawal.",
      );
    });

    it('shows no form when no account is approved', async () => {
      const page = await setup();
      page.loadAccounts([ACCOUNTS[2], ACCOUNTS[3]]);
      expect(page.$('form')).toBeNull();
      expect(page.$('app-empty-state')?.textContent).toContain('No approved accounts');
    });

    it('offers Try again when the accounts cannot be loaded', async () => {
      const page = await setup();
      page.failAccounts();
      expect(page.text()).toContain("We couldn't load the accounts.");
      page.$<HTMLButtonElement>('button.retry')!.click();
      expect(getAccounts).toHaveBeenCalledTimes(2);
    });

    it('loads nothing for a session that is not an administrator', async () => {
      TestBed.resetTestingModule();
      const page = await setup();
      user.set({ userId: 7, username: 'sam', role: 'CUSTOMER' });
      page.render();
      expect(getAccounts).toHaveBeenCalledTimes(1);
      expect(page.$('form')).toBeNull();
    });
  });

  describe('validation (nothing is sent)', () => {
    it.each([
      ['', 'Enter an amount.'],
      ['abc', 'Enter a valid amount, such as 25 or 25.50.'],
      ['0', 'Amount must be greater than zero.'],
      ['-5', 'Amount must be greater than zero.'],
      ['1.234', 'Amount must not contain fractional cents.'],
    ])('rejects the amount "%s"', async (amount, message) => {
      const page = await setup('/admin/transactions/deposit?accountId=1001');
      page.loadAccounts();
      page.type(amount);
      page.review();
      expect(page.errors('amount')).toContain(message);
      expect(page.$('#admin-tx-amount')?.getAttribute('aria-invalid')).toBe('true');
      expect(page.dialogOpen()).toBe(false);
      expect(deposit).not.toHaveBeenCalled();
    });

    it('blocks a withdrawal larger than the known balance', async () => {
      const page = await setup('/admin/transactions/withdraw?accountId=2002');
      page.loadAccounts();
      page.type('25.01');
      page.review();
      expect(page.errors('amount')).toContain(
        'Insufficient funds. The available balance is $25.00.',
      );
      expect(page.dialogOpen()).toBe(false);
    });

    it('needs two different accounts for a transfer', async () => {
      const page = await setup('/admin/transactions/transfer');
      page.loadAccounts();
      expect(page.options('#admin-tx-destination')).toEqual(['1001', '2002']);
      page.type('10');
      page.review();
      expect(page.errors('source')).toContain('Choose the account to transfer from.');
      expect(page.errors('destination')).toContain('Choose the account to transfer to.');
      page.source('1001');
      page.destination('1001');
      page.review();
      expect(page.errors('destination')).toContain(
        'Source and destination accounts must be different.',
      );
      expect(page.dialogOpen()).toBe(false);
      expect(transfer).not.toHaveBeenCalled();
    });

    it('blocks a transfer beyond the source funds or the receiving account limit', async () => {
      const page = await setup('/admin/transactions/transfer');
      page.loadAccounts([
        account({ id: '1001', balanceCents: 1000 }),
        account({ id: '2002', balanceCents: 999_999_999_999_500 }),
      ]);
      page.source('1001');
      page.destination('2002');
      page.type('10.01');
      page.review();
      expect(page.errors('amount')).toContain(
        'Insufficient funds. The available balance is $10.00.',
      );
      page.type('6');
      page.review();
      expect(page.errors('amount')).toContain(
        'This transfer would exceed the maximum balance of the receiving account.',
      );
      expect(transfer).not.toHaveBeenCalled();
    });
  });

  describe('confirmation and sending', () => {
    it('shows a summary, and Cancel sends nothing and keeps the amount', async () => {
      const page = await setup('/admin/transactions/deposit?accountId=1001');
      page.loadAccounts();
      page.type('25.5');
      page.review();
      expect(page.dialogOpen()).toBe(true);
      expect(page.dialogText()).toContain(
        'Deposit $25.50 to account 1001? Current balance: $7,500.00.',
      );
      page.cancel();
      expect(page.dialogOpen()).toBe(false);
      expect(deposit).not.toHaveBeenCalled();
      expect(page.$<HTMLInputElement>('#admin-tx-amount')?.value).toBe('25.5');
    });

    it.each([
      ['deposit', () => deposit, 'Deposit $40.00 to account 2002?'],
      ['withdraw', () => withdraw, 'Withdraw $40.00 from account 2002?'],
    ] as const)(
      'sends one %s to the admin service with the exact account and amount',
      async (operation, method, summary) => {
        const page = await setup(`/admin/transactions/${operation}?accountId=2002`);
        page.loadAccounts([account({ id: '2002', balanceCents: 10000 })]);
        page.type('40');
        page.review();
        expect(page.dialogText()).toContain(summary);
        page.confirm();
        page.confirm();
        expect(method()).toHaveBeenCalledTimes(1);
        expect(method()).toHaveBeenCalledWith(
          { accountId: '2002', amountCents: 4000 },
          { handleErrorInline: true },
        );
        const others = [deposit, withdraw, transfer].filter((fn) => fn !== method());
        for (const other of others) expect(other).not.toHaveBeenCalled();
      },
    );

    it('sends one transfer with both accounts after a summary of both', async () => {
      const page = await setup('/admin/transactions/transfer');
      page.loadAccounts();
      page.source('1001');
      page.destination('2002');
      page.type('$1,000');
      page.review();
      expect(page.dialogText()).toContain(
        'Transfer $1,000.00 from account 1001 (balance $7,500.00) to account 2002 (balance $25.00)?',
      );
      page.confirm();
      page.confirm();
      expect(transfer).toHaveBeenCalledTimes(1);
      expect(transfer).toHaveBeenCalledWith(
        { sourceAccountId: '1001', destinationAccountId: '2002', amountCents: 100000 },
        { handleErrorInline: true },
      );
    });

    it('locks the form while the request runs, so a second submit sends nothing', async () => {
      const page = await setup('/admin/transactions/deposit?accountId=1001');
      page.loadAccounts();
      page.type('5');
      page.review();
      page.confirm();
      expect(page.submitButton().disabled).toBe(true);
      expect(page.submitButton().textContent?.trim()).toBe('Processing…');
      expect(page.$<HTMLInputElement>('#admin-tx-amount')!.disabled).toBe(true);
      page.review();
      expect(page.dialogOpen()).toBe(false);
      expect(deposit).toHaveBeenCalledTimes(1);
    });

    it('sends nothing if a different person signs in while the summary is open', async () => {
      const page = await setup('/admin/transactions/deposit?accountId=1001');
      page.loadAccounts();
      page.type('5');
      page.review();
      user.set({ ...ADMIN });
      page.render();
      expect(page.dialogOpen()).toBe(false);
      expect(deposit).not.toHaveBeenCalled();
    });
  });

  describe('results', () => {
    it('shows the verified result and reloads every balance from the server', async () => {
      const page = await setup('/admin/transactions/transfer');
      page.loadAccounts();
      page.source('1001');
      page.destination('2002');
      page.type('100');
      page.review();
      page.confirm();
      page.answer(account({ id: '1001', balanceCents: 740000 }));
      expect(page.$('app-success-message')?.textContent).toContain(
        '$100.00 transferred from account 1001 to account 2002. New balance of account 1001: $7,400.00.',
      );
      expect(getAccounts).toHaveBeenCalledTimes(2);
      page.loadAccounts([
        account({ id: '1001', balanceCents: 740000 }),
        account({ id: '2002', balanceCents: 12500 }),
      ]);
      expect(page.$('#admin-tx-source-balance')?.textContent?.trim()).toBe(
        'Current balance: $7,400.00',
      );
      expect(page.$('#admin-tx-destination-balance')?.textContent?.trim()).toBe(
        'Current balance: $125.00',
      );
      expect(page.$<HTMLInputElement>('#admin-tx-amount')?.value).toBe('');
      expect(page.$('app-success-message')).not.toBeNull();
      expect(transfer).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        new ApiError(400, 'BAD_REQUEST', 'x'),
        "The bank did not accept this withdrawal. Check the amount and the accounts' statuses and balances, then try again. Nothing was withdrawn.",
      ],
      [
        new ApiError(404, 'RESOURCE_NOT_FOUND', 'x'),
        'An account in this withdrawal no longer exists. Refresh and choose again. Nothing was withdrawn.',
      ],
      [
        new ApiError(
          403,
          'ACCESS_DENIED',
          'This request was denied. Check your access or refresh the page.',
        ),
        'This request was denied. Check your access or refresh the page.',
      ],
    ])('explains a refusal (%s) and does not retry', async (error, message) => {
      const page = await setup('/admin/transactions/withdraw?accountId=1001');
      page.loadAccounts();
      page.type('40');
      page.review();
      page.confirm();
      page.fail(error);
      expect(page.$('app-error-message')?.textContent).toContain(message);
      expect(page.$('app-success-message')).toBeNull();
      expect(page.submitButton().disabled).toBe(false);
      expect(withdraw).toHaveBeenCalledTimes(1);
      expect(getAccounts).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['no connection', new ApiError(0, 'UNKNOWN_ERROR', 'x')],
      ['a server error', new ApiError(500, 'DATABASE_ERROR', 'x')],
      ['an unreadable success', new ApiError(502, 'INVALID_RESPONSE', 'x')],
    ])(
      'never treats %s as success and blocks new operations until refreshed',
      async (_label, error) => {
        const page = await setup('/admin/transactions/deposit?accountId=1001');
        page.loadAccounts();
        page.type('25');
        page.review();
        page.confirm();
        page.fail(error);
        expect(page.$('app-success-message')).toBeNull();
        expect(page.text()).toContain(
          "We couldn't confirm whether the deposit went through. Refresh the balances and check them before doing anything else.",
        );
        expect(page.submitButton().disabled).toBe(true);
        page.review();
        expect(page.dialogOpen()).toBe(false);
        expect(deposit).toHaveBeenCalledTimes(1);

        page.$<HTMLButtonElement>('button.refresh')!.click();
        page.render();
        page.loadAccounts([account({ id: '1001', balanceCents: 752500 })]);
        expect(page.$('#admin-tx-source-balance')?.textContent?.trim()).toBe(
          'Current balance: $7,525.00',
        );
        expect(page.submitButton().disabled).toBe(false);
        expect(deposit).toHaveBeenCalledTimes(1);
      },
    );
  });
});

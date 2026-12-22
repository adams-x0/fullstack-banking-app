import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Subject, type Observable } from 'rxjs';
import { SessionService } from '../../../../core/services/session.service';
import { ApiError } from '../../../../core/models/api-error.model';
import type { Account } from '../../../accounts/models/account.model';
import { AccountService } from '../../../accounts/services/account.service';
import type { AmountInput, TransactionOptions } from '../../models/transaction.model';
import { TransactionService } from '../../services/transaction.service';
import { customerTransactionsRoutes } from '../../transactions.routes';

function account(changes: Partial<Account> = {}): Account {
  return {
    id: '1001',
    type: 'INDIVIDUAL',
    status: 'APPROVED',
    balanceCents: 750000,
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    ownership: { appliedByUserId: 7, reviewedByUserId: 3 },
    ...changes,
  };
}

const ACCOUNTS = [
  account({ id: '1001', balanceCents: 750000 }),
  account({ id: '1002', type: 'JOINT', balanceCents: 2500 }),
  account({ id: '1003', status: 'PENDING', balanceCents: 0 }),
  account({ id: '1004', status: 'DENIED', balanceCents: 0 }),
];

type Send = (input: AmountInput, options?: TransactionOptions) => Observable<Account>;

describe('AccountTransaction', () => {
  let accountLoads: Subject<Account[]>[];
  let sends: Subject<Account>[];
  let getAccounts: ReturnType<typeof vi.fn<() => Observable<Account[]>>>;
  let deposit: ReturnType<typeof vi.fn<Send>>;
  let withdraw: ReturnType<typeof vi.fn<Send>>;

  async function setup(url = '/customer/transactions/deposit') {
    accountLoads = [];
    sends = [];
    getAccounts = vi.fn(() => {
      const load = new Subject<Account[]>();
      accountLoads.push(load);
      return load;
    });
    const send = () => {
      const response = new Subject<Account>();
      sends.push(response);
      return response;
    };
    deposit = vi.fn<Send>(send);
    withdraw = vi.fn<Send>(send);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'customer/transactions', children: customerTransactionsRoutes },
          { path: 'customer/accounts', children: [] },
          { path: 'customer/accounts/:id', children: [] },
        ]),
        { provide: AccountService, useValue: { getAccounts } },
        { provide: TransactionService, useValue: { deposit, withdraw, transfer: vi.fn(send) } },
      ],
    });
    TestBed.inject(SessionService).setUser({ userId: 7, role: 'CUSTOMER', username: 'sam' });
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
    return {
      root,
      harness,
      $,
      render,
      loadAccounts(accounts: Account[] = ACCOUNTS) {
        accountLoads.at(-1)!.next(accounts);
        accountLoads.at(-1)!.complete();
        render();
      },
      failAccounts() {
        accountLoads.at(-1)!.error(new ApiError(500, 'UNKNOWN_ERROR', 'x'));
        render();
      },
      choose(id: string) {
        const select = $<HTMLSelectElement>('#tx-account')!;
        select.value = id;
        select.dispatchEvent(new Event('change'));
        render();
      },
      type(amount: string) {
        const input = $<HTMLInputElement>('#tx-amount')!;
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
      options: () =>
        Array.from(root.querySelectorAll<HTMLOptionElement>('#tx-account option'))
          .filter((option) => option.value)
          .map((option) => option.value),
      selected: () => $<HTMLSelectElement>('#tx-account')!.value,
      dialogOpen: () => $<HTMLDialogElement>('dialog')!.open,
      text: () => root.textContent!.replace(/\s+/g, ' '),
    };
  }

  describe('choosing an account', () => {
    it('loads the accounts, then offers only approved ones with their balances', async () => {
      const page = await setup();
      expect(getAccounts).toHaveBeenCalledTimes(1);
      expect(page.$('app-loading-spinner')?.textContent).toContain('Loading your accounts');
      page.loadAccounts();
      expect(page.$('h1')?.textContent).toBe('Deposit funds');
      expect(page.options()).toEqual(['1001', '1002']);
      expect(page.$('#tx-account')?.textContent).toContain('Account 1002 · Joint · $25.00');
      expect(page.selected()).toBe('');
      page.choose('1002');
      expect(page.$('#tx-balance')?.textContent?.trim()).toBe('Current balance: $25.00');
    });

    it('preselects the account from the link when it is eligible', async () => {
      const page = await setup('/customer/transactions/withdraw?accountId=1002');
      page.loadAccounts();
      expect(page.$('h1')?.textContent).toBe('Withdraw funds');
      expect(page.selected()).toBe('1002');
      expect(page.$('.requested-problem')).toBeNull();
    });

    it.each([
      ['1003', 'Account 1003'],
      ['9999', 'Account 9999'],
      ['abc', 'The account in the link'],
    ])(
      'explains that account %s from the link cannot be used, and selects nothing',
      async (id, name) => {
        const page = await setup(`/customer/transactions/deposit?accountId=${id}`);
        page.loadAccounts();
        expect(page.selected()).toBe('');
        expect(page.$('.requested-problem')?.textContent).toBe(
          `${name} can't be used for this deposit. Choose one of your approved accounts.`,
        );
      },
    );

    it('does not substitute a different account for an ineligible ID', async () => {
      const page = await setup('/customer/transactions/deposit?accountId=1003');
      page.loadAccounts([ACCOUNTS[0], ACCOUNTS[2]]);
      expect(page.selected()).toBe('');
      expect(page.$('.requested-problem')).toBeTruthy();
    });

    it('changes accounts on a reused route and drops the previous confirmation', async () => {
      const page = await setup('/customer/transactions/withdraw?accountId=1001');
      page.loadAccounts();
      page.type('10');
      page.review();
      await page.harness.navigateByUrl('/customer/transactions/withdraw?accountId=1002');
      expect(page.selected()).toBe('1002');
      expect(page.dialogOpen()).toBe(false);
      expect(page.$<HTMLInputElement>('#tx-amount')!.value).toBe('');
      expect(getAccounts).toHaveBeenCalledTimes(1);
      expect(withdraw).not.toHaveBeenCalled();
    });

    it('selects the only eligible account automatically', async () => {
      const page = await setup();
      page.loadAccounts([ACCOUNTS[1], ACCOUNTS[2]]);
      expect(page.options()).toEqual(['1002']);
      expect(page.selected()).toBe('1002');
    });

    it('shows no form when no account is approved', async () => {
      const page = await setup();
      page.loadAccounts([ACCOUNTS[2], ACCOUNTS[3]]);
      expect(page.$('form')).toBeNull();
      expect(page.$('app-empty-state')?.textContent).toContain(
        'You need an approved bank account to perform this operation.',
      );
      expect(page.$('a[href="/customer/accounts"]')).not.toBeNull();
    });

    it('offers Try again when the accounts cannot be loaded', async () => {
      const page = await setup();
      page.failAccounts();
      expect(page.text()).toContain("We couldn't load your accounts.");
      expect(page.$('form')).toBeNull();
      page.$<HTMLButtonElement>('.btn--secondary')!.click();
      expect(getAccounts).toHaveBeenCalledTimes(2);
    });
  });

  describe('validation (nothing is sent)', () => {
    it.each([
      ['', 'Enter an amount.'],
      ['abc', 'Enter a valid amount, such as 25 or 25.50.'],
      ['0', 'Amount must be greater than zero.'],
      ['-5', 'Amount must be greater than zero.'],
      ['10.005', 'Amount must not contain fractional cents.'],
    ])('rejects the amount "%s"', async (amount, message) => {
      const page = await setup('/customer/transactions/deposit?accountId=1001');
      page.loadAccounts();
      page.type(amount);
      expect(page.$('#tx-amount-errors')?.textContent).not.toContain(message);
      page.review();
      expect(page.$('#tx-amount-errors')?.textContent).toContain(message);
      expect(page.$('#tx-amount')?.getAttribute('aria-invalid')).toBe('true');
      expect(page.dialogOpen()).toBe(false);
      expect(deposit).not.toHaveBeenCalled();
    });

    it('asks for an account when none is chosen', async () => {
      const page = await setup();
      page.loadAccounts();
      page.type('25');
      page.review();
      expect(page.$('#tx-account-errors')?.textContent).toContain('Choose an account.');
      expect(page.$('#tx-account')?.getAttribute('aria-invalid')).toBe('true');
      expect(page.dialogOpen()).toBe(false);
    });

    it('blocks a withdrawal larger than the known balance, but allows the whole balance', async () => {
      const page = await setup('/customer/transactions/withdraw?accountId=1002');
      page.loadAccounts();
      page.type('25.01');
      page.review();
      expect(page.$('#tx-amount-errors')?.textContent).toContain(
        'Insufficient funds. The available balance is $25.00.',
      );
      expect(page.dialogOpen()).toBe(false);
      page.type('25');
      page.review();
      expect(page.dialogOpen()).toBe(true);
      expect(withdraw).not.toHaveBeenCalled();
    });

    it('leaves an unknown balance to the backend', async () => {
      const page = await setup('/customer/transactions/withdraw?accountId=1001');
      page.loadAccounts([account({ id: '1001', balanceCents: null })]);
      page.type('100');
      page.review();
      expect(page.dialogOpen()).toBe(true);
    });

    it('blocks a deposit that would pass the maximum balance', async () => {
      const page = await setup('/customer/transactions/deposit?accountId=1001');
      page.loadAccounts([account({ id: '1001', balanceCents: 999_999_999_999_900 })]);
      page.type('1.00');
      page.review();
      expect(page.$('#tx-amount-errors')?.textContent).toContain(
        'This deposit would exceed the maximum account balance.',
      );
      expect(page.dialogOpen()).toBe(false);
    });
  });

  describe('confirmation', () => {
    it('asks first, and Cancel sends nothing and keeps the amount', async () => {
      const page = await setup('/customer/transactions/deposit?accountId=1001');
      page.loadAccounts();
      page.type('25.5');
      page.review();
      expect(page.dialogOpen()).toBe(true);
      expect(page.$('dialog')?.textContent).toContain(
        'Deposit $25.50 to account 1001? Current balance: $7,500.00.',
      );
      expect(deposit).not.toHaveBeenCalled();
      page.cancel();
      expect(page.dialogOpen()).toBe(false);
      expect(deposit).not.toHaveBeenCalled();
      expect(page.$<HTMLInputElement>('#tx-amount')?.value).toBe('25.5');
    });

    it('sends the exact account and amount once, and locks the form while it runs', async () => {
      const page = await setup('/customer/transactions/deposit?accountId=1002');
      page.loadAccounts();
      page.type('$1,250.75');
      page.review();
      page.confirm();
      page.confirm();
      expect(deposit).toHaveBeenCalledTimes(1);
      expect(deposit).toHaveBeenCalledWith(
        { accountId: '1002', amountCents: 125075 },
        { handleErrorInline: true },
      );
      expect(withdraw).not.toHaveBeenCalled();
      const button = page.$<HTMLButtonElement>('button[type="submit"]')!;
      expect(button.disabled).toBe(true);
      expect(button.textContent?.trim()).toBe('Processing…');
      expect(page.$<HTMLInputElement>('#tx-amount')!.disabled).toBe(true);
      expect(page.$<HTMLSelectElement>('#tx-account')!.disabled).toBe(true);
      page.review();
      expect(page.dialogOpen()).toBe(false);
      expect(deposit).toHaveBeenCalledTimes(1);
    });

    it('uses withdraw on the withdraw page', async () => {
      const page = await setup('/customer/transactions/withdraw?accountId=1001');
      page.loadAccounts();
      page.type('40');
      page.review();
      expect(page.$('dialog')?.textContent).toContain('Withdraw $40.00 from account 1001?');
      page.confirm();
      expect(withdraw).toHaveBeenCalledWith(
        { accountId: '1001', amountCents: 4000 },
        { handleErrorInline: true },
      );
      expect(deposit).not.toHaveBeenCalled();
    });
  });

  describe('results', () => {
    it('discards late results and loaded accounts when the customer changes', async () => {
      const page = await setup();
      page.loadAccounts([ACCOUNTS[0]]);
      page.type('10');
      page.review();
      page.confirm();
      TestBed.inject(SessionService).setUser({ userId: 8, username: 'lee', role: 'CUSTOMER' });
      page.render();
      expect(sends[0].observed).toBe(false);
      page.answer(account());
      expect(page.$('app-success-message')).toBeNull();
      expect(page.text()).not.toContain('1001');
      page.loadAccounts([]);
      expect(page.text()).toContain('No eligible accounts');
    });

    it('retains the confirmed account on a pending write when the route changes', async () => {
      const page = await setup('/customer/transactions/deposit?accountId=1001');
      page.loadAccounts();
      page.type('10');
      page.review();
      page.confirm();
      await page.harness.navigateByUrl('/customer/transactions/deposit?accountId=1002');
      expect(page.selected()).toBe('1001');
      page.answer(account());
      expect(page.selected()).toBe('1002');
      expect(page.$('app-success-message')?.textContent).toContain('account 1001');
      expect(deposit).toHaveBeenCalledTimes(1);
    });

    it('clears the last receipt when starting another operation', async () => {
      const page = await setup();
      page.loadAccounts([ACCOUNTS[0]]);
      page.type('10');
      page.review();
      page.confirm();
      page.answer(account());
      page.type('5');
      expect(page.$('app-success-message')).toBeNull();
      page.review();
      page.cancel();
      expect(page.$('app-success-message')).toBeNull();
      expect(deposit).toHaveBeenCalledTimes(1);
    });

    it('shows the verified result and refreshes the balance from the answer', async () => {
      const page = await setup('/customer/transactions/deposit?accountId=1001');
      page.loadAccounts();
      page.type('25');
      page.review();
      page.confirm();
      page.answer(account({ id: '1001', balanceCents: 752500 }));
      expect(page.$('app-success-message')?.textContent).toContain(
        '$25.00 deposited to account 1001. New balance: $7,525.00.',
      );
      expect(page.$('#tx-balance')?.textContent?.trim()).toBe('Current balance: $7,525.00');
      expect(page.$('#tx-account')?.textContent).toContain('Account 1001 · Individual · $7,525.00');
      expect(page.$<HTMLInputElement>('#tx-amount')?.value).toBe('');
      expect(page.$<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
      expect(page.$('a.account-link')?.getAttribute('href')).toBe('/customer/accounts/1001');
      expect(getAccounts).toHaveBeenCalledTimes(1);
    });

    it.each([
      [
        new ApiError(400, 'BAD_REQUEST', 'x'),
        "The bank did not accept this withdrawal. Check the amount and the account's balance, then try again. Nothing was withdrawn.",
      ],
      [
        new ApiError(404, 'RESOURCE_NOT_FOUND', 'x'),
        "This account isn't available. Refresh and choose another account. Nothing was withdrawn.",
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
      const page = await setup('/customer/transactions/withdraw?accountId=1001');
      page.loadAccounts();
      page.type('40');
      page.review();
      page.confirm();
      page.fail(error);
      expect(page.$('app-error-message')?.textContent).toContain(message);
      expect(page.$('app-success-message')).toBeNull();
      expect(page.$('#tx-balance')?.textContent?.trim()).toBe('Current balance: $7,500.00');
      expect(page.$<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
      expect(page.$<HTMLInputElement>('#tx-amount')?.value).toBe('40');
      expect(withdraw).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['no connection', new ApiError(0, 'UNKNOWN_ERROR', 'x')],
      ['a server error', new ApiError(500, 'DATABASE_ERROR', 'x')],
      ['an unreadable success', new ApiError(502, 'INVALID_RESPONSE', 'x')],
      ['a 200 with an unreadable body', new ApiError(200, 'UNKNOWN_ERROR', 'x')],
    ])(
      'never treats %s as success: asks the user to check, and never resends',
      async (_label, error) => {
        const page = await setup('/customer/transactions/deposit?accountId=1001');
        page.loadAccounts();
        page.type('25');
        page.review();
        page.confirm();
        page.fail(error);
        expect(page.$('app-success-message')).toBeNull();
        expect(page.text()).toContain(
          "We couldn't confirm whether your deposit went through. Refresh your balance and check it before trying again.",
        );
        expect(deposit).toHaveBeenCalledTimes(1);

        page.review();
        expect(page.dialogOpen()).toBe(false);
        expect(page.$<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
        page.$<HTMLButtonElement>('button.refresh')!.click();
        page.render();
        expect(getAccounts).toHaveBeenCalledTimes(2);
        page.loadAccounts([account({ id: '1001', balanceCents: 752500 })]);
        expect(page.$('#tx-balance')?.textContent?.trim()).toBe('Current balance: $7,525.00');
        expect(page.selected()).toBe('1001');
        expect(deposit).toHaveBeenCalledTimes(1);
      },
    );
  });

  it('blocks overdrawn transfers and requires a balance check after an uncertain transfer', async () => {
    const page = await setup('/customer/transactions/transfer?accountId=1002');
    page.loadAccounts();
    const destination = page.$<HTMLInputElement>('#tx-destination')!;
    destination.value = '123';
    destination.dispatchEvent(new Event('input'));
    page.type('25.01');
    page.review();
    expect(page.text()).toContain('Insufficient funds');
    expect(page.dialogOpen()).toBe(false);
    page.type('2.50');
    page.review();
    page.confirm();
    page.fail(new ApiError(0, 'UNKNOWN_ERROR', 'network'));
    expect(page.text()).toContain("couldn't confirm");
    page.review();
    expect(page.dialogOpen()).toBe(false);
    expect(sends).toHaveLength(1);
    page.$<HTMLButtonElement>('.refresh')!.click();
    page.loadAccounts();
    expect(page.$<HTMLInputElement>('#tx-amount')!.value).toBe('');
    expect(sends).toHaveLength(1);
  });
});

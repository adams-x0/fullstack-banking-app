import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { ConfirmationDialog } from '../../../../shared/components/confirmation-dialog/confirmation-dialog';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { FormError } from '../../../../shared/components/form-error/form-error';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { SuccessMessage } from '../../../../shared/components/success-message/success-message';
import { formatBalance, type Account } from '../../../accounts/models/account.model';
import { AccountService } from '../../../accounts/services/account.service';
import {
  ACTION_UNAVAILABLE_MESSAGES,
  getEligibleAccounts,
} from '../../../accounts/utils/account-eligibility.utils';
import { TransactionService } from '../../services/transaction.service';
import {
  isOutcomeUnknown,
  MAX_AMOUNT_CENTS,
  parseAmount,
} from '../../utils/transaction-validation.utils';

/** Which page this is. Set by the route's data: { operation: 'deposit' | 'withdraw' }. */
export type AmountOperation = 'deposit' | 'withdraw';

/** The words that differ between the two pages. */
const OPERATIONS = {
  deposit: {
    action: 'DEPOSIT',
    title: 'Deposit funds',
    intro: 'Add money to one of your approved accounts.',
    label: 'Deposit',
    noun: 'deposit',
    preposition: 'to',
    done: 'deposited',
  },
  withdraw: {
    action: 'WITHDRAW',
    title: 'Withdraw funds',
    intro: 'Take money out of one of your approved accounts.',
    label: 'Withdraw',
    noun: 'withdrawal',
    preposition: 'from',
    done: 'withdrawn',
  },
} as const;

type LoadState = 'loading' | 'loaded' | 'error';

type Submission =
  | { state: 'idle' | 'saving' }
  | { state: 'confirm'; accountId: string; amountCents: number; balanceCents: number | null }
  | { state: 'success'; message: string; accountId: string }
  | { state: 'refused' | 'unknown'; message: string };

/**
 * /customer/transactions/deposit and /customer/transactions/withdraw.
 *
 * 1. Loads the customer's accounts and offers only the ones that allow this action
 *    (APPROVED, accepted ownership: getEligibleAccounts). ?accountId=1001 preselects one.
 * 2. Checks the amount (parseAmount) and, when the balance is known, the balance limits.
 *    These checks only guide the user: the backend decides.
 * 3. Asks for confirmation, then sends exactly one request. The button stays disabled
 *    until the answer arrives, and nothing is ever resent automatically.
 * 4. Success shows the new balance from the server's answer. A refusal says nothing
 *    changed. An unknown outcome (no connection, server error) asks the user to refresh
 *    and check the balance before trying again.
 */
@Component({
  selector: 'app-account-transaction',
  standalone: true,
  imports: [
    RouterLink,
    ConfirmationDialog,
    EmptyState,
    ErrorMessage,
    FormError,
    LoadingSpinner,
    SuccessMessage,
  ],
  templateUrl: './account-transaction.html',
  styleUrl: './account-transaction.css',
})
export class AccountTransaction {
  private readonly accountService = inject(AccountService);
  private readonly transactions = inject(TransactionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  protected readonly operation: AmountOperation =
    this.route.snapshot.data['operation'] === 'withdraw' ? 'withdraw' : 'deposit';
  protected readonly text = OPERATIONS[this.operation];
  protected readonly routes = APP_ROUTES.customer;
  protected readonly formatBalance = formatBalance;
  protected readonly noApprovedAccount = ACTION_UNAVAILABLE_MESSAGES.noApprovedAccount;

  /** The account named in the link (?accountId=), only a suggestion: it is re-checked below. */
  private readonly requestedId = this.route.snapshot.queryParamMap.get('accountId');

  protected readonly loadState = signal<LoadState>('loading');
  private readonly accounts = signal<Account[]>([]);
  protected readonly eligible = computed(() =>
    getEligibleAccounts(this.accounts(), this.text.action),
  );

  protected readonly selectedId = signal('');
  protected readonly selected = computed(
    () => this.eligible().find((account) => account.id === this.selectedId()) ?? null,
  );
  protected readonly amountText = signal('');
  /** Errors appear only after the first submit, not while the user is still typing. */
  protected readonly showErrors = signal(false);
  protected readonly submission = signal<Submission>({ state: 'idle' });
  protected readonly saving = computed(() => this.submission().state === 'saving');

  private readonly amount = computed(() => parseAmount(this.amountText()));

  protected readonly accountErrors = computed(() =>
    this.selected() ? [] : ['Choose an account.'],
  );

  protected readonly amountErrors = computed((): string[] => {
    const amount = this.amount();
    if (!amount.valid) return [amount.message];
    const balance = this.selected()?.balanceCents ?? null;
    // An unknown balance can't be checked here; the backend still checks it.
    if (balance === null) return [];
    if (this.operation === 'withdraw' && amount.value > balance) {
      return [`Insufficient funds. The available balance is ${formatBalance(balance)}.`];
    }
    if (this.operation === 'deposit' && balance + amount.value > MAX_AMOUNT_CENTS) {
      return ['This deposit would exceed the maximum account balance.'];
    }
    return [];
  });

  /** Explains why the account from the link isn't selected, without saying whether it exists. */
  protected readonly requestedProblem = computed(() => {
    const id = this.requestedId;
    if (id === null || this.loadState() !== 'loaded') return null;
    if (this.eligible().some((account) => account.id === id)) return null;
    const which = /^[1-9]\d{0,18}$/.test(id) ? `Account ${id}` : 'The account in the link';
    return `${which} can't be used for this ${this.text.noun}. Choose one of your approved accounts.`;
  });

  /** The question in the confirmation dialog, e.g. "Deposit $25.00 to account 1001?". */
  protected readonly confirmation = computed(() => {
    const request = this.submission();
    if (request.state !== 'confirm') return '';
    return (
      `${this.text.label} ${formatBalance(request.amountCents)} ${this.text.preposition} ` +
      `account ${request.accountId}? Current balance: ${formatBalance(request.balanceCents)}.`
    );
  });

  private loading?: Subscription;

  constructor() {
    this.load();
  }

  /** (Re)loads the accounts and balances. Never sends a transaction. */
  protected load() {
    if (this.saving()) return;
    this.loading?.unsubscribe();
    this.loadState.set('loading');
    this.loading = this.accountService
      .getAccounts()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (accounts) => {
          this.accounts.set(accounts);
          this.loadState.set('loaded');
          this.selectDefault();
        },
        error: () => {
          this.accounts.set([]);
          this.loadState.set('error');
        },
      });
  }

  protected chooseAccount(event: Event) {
    this.selectedId.set((event.target as HTMLSelectElement).value);
  }

  protected typeAmount(event: Event) {
    this.amountText.set((event.target as HTMLInputElement).value);
  }

  /** First step: check the form, then ask for confirmation. Sends nothing. */
  protected review(event: Event) {
    event.preventDefault();
    if (this.saving() || this.loadState() !== 'loaded') return;
    this.showErrors.set(true);
    const account = this.selected();
    const amount = this.amount();
    if (!account || !amount.valid || this.amountErrors().length) return;
    this.submission.set({
      state: 'confirm',
      accountId: account.id,
      amountCents: amount.value,
      balanceCents: account.balanceCents,
    });
  }

  protected cancel() {
    if (this.submission().state === 'confirm') this.submission.set({ state: 'idle' });
  }

  /** Second step: the user confirmed. Sends the one request. */
  protected confirm() {
    const request = this.submission();
    if (request.state !== 'confirm') return;
    this.submission.set({ state: 'saving' });

    const input = { accountId: request.accountId, amountCents: request.amountCents };
    const options = { handleErrorInline: true };
    const call =
      this.operation === 'deposit'
        ? this.transactions.deposit(input, options)
        : this.transactions.withdraw(input, options);

    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (account) => {
        // The answer is the server's current record, so it replaces what is shown.
        this.accounts.update((list) =>
          list.map((existing) => (existing.id === account.id ? account : existing)),
        );
        this.amountText.set('');
        this.showErrors.set(false);
        this.submission.set({
          state: 'success',
          accountId: account.id,
          message:
            `${formatBalance(request.amountCents)} ${this.text.done} ${this.text.preposition} ` +
            `account ${account.id}. New balance: ${formatBalance(account.balanceCents)}.`,
        });
      },
      error: (error: unknown) => this.submission.set(this.failure(error)),
    });
  }

  private failure(error: unknown): Submission {
    const { noun, done } = this.text;
    if (isOutcomeUnknown(error)) {
      return {
        state: 'unknown',
        message: `We couldn't confirm whether your ${noun} went through. Refresh your balance and check it before trying again.`,
      };
    }
    if (error instanceof ApiError && error.status === 404) {
      return {
        state: 'refused',
        message: `This account isn't available. Refresh and choose another account. Nothing was ${done}.`,
      };
    }
    if (error instanceof ApiError && error.status === 400) {
      return {
        state: 'refused',
        message: `The bank did not accept this ${noun}. Check the amount and the account's balance, then try again. Nothing was ${done}.`,
      };
    }
    return {
      state: 'refused',
      message:
        error instanceof ApiError ? error.message : 'Something went wrong. Please try again.',
    };
  }

  // Keep the current choice if it is still usable; otherwise the link's account; otherwise
  // the only account when there is just one.
  private selectDefault() {
    const ids = this.eligible().map((account) => account.id);
    if (ids.includes(this.selectedId())) return;
    if (this.requestedId !== null && ids.includes(this.requestedId)) {
      this.selectedId.set(this.requestedId);
    } else {
      this.selectedId.set(ids.length === 1 ? ids[0] : '');
    }
  }
}

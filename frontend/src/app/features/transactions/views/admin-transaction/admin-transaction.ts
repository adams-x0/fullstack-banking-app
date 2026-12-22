import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import type { Observable, Subscription } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { SessionService } from '../../../../core/services/session.service';
import { ConfirmationDialog } from '../../../../shared/components/confirmation-dialog/confirmation-dialog';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { FormError } from '../../../../shared/components/form-error/form-error';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { SuccessMessage } from '../../../../shared/components/success-message/success-message';
import { formatBalance, type Account } from '../../../accounts/models/account.model';
import { getEligibleAccounts } from '../../../accounts/utils/account-eligibility.utils';
import { AdminTransactionService } from '../../services/admin-transaction.service';
import {
  isOutcomeUnknown,
  MAX_AMOUNT_CENTS,
  parseAmount,
  TRANSACTION_MESSAGES,
} from '../../utils/transaction-validation.utils';

/** Which page this is. Set by the route's data: { operation: 'deposit' | 'withdraw' | 'transfer' }. */
export type AdminOperation = 'deposit' | 'withdraw' | 'transfer';

/** The words that differ between the three pages. */
const OPERATIONS = {
  deposit: {
    action: 'DEPOSIT',
    title: 'Deposit to an account',
    label: 'Deposit',
    noun: 'deposit',
    done: 'deposited',
  },
  withdraw: {
    action: 'WITHDRAW',
    title: 'Withdraw from an account',
    label: 'Withdraw',
    noun: 'withdrawal',
    done: 'withdrawn',
  },
  transfer: {
    action: 'TRANSFER',
    title: 'Transfer between accounts',
    label: 'Transfer',
    noun: 'transfer',
    done: 'transferred',
  },
} as const;

type LoadState = 'loading' | 'loaded' | 'error';

interface Request {
  sourceId: string;
  destinationId: string | null;
  amountCents: number;
}

type Submission =
  | { state: 'idle' | 'saving' }
  | ({ state: 'confirm'; summary: string } & Request)
  | { state: 'success'; message: string; accountId: string }
  | { state: 'refused' | 'unknown'; message: string };

/**
 * /admin/transactions/deposit, /withdraw and /transfer (ADMIN only: the admin area's guards).
 *
 * 1. Loads every account (GET /api/v1/bank/accounts) and offers the APPROVED ones, whoever
 *    owns them. ?accountId=1001 preselects the (source) account if it is eligible.
 * 2. Checks the amount, two different accounts for a transfer, and the known balances
 *    (funds, maximum balance). These checks only guide the admin: the backend decides.
 * 3. Shows a confirmation summary, then sends exactly one request to the admin endpoint.
 *    The form stays locked until the answer arrives; nothing is ever resent automatically.
 * 4. Success shows the server's new balance and reloads the accounts (a transfer also changes
 *    the receiving account). A refusal says nothing changed. An unknown outcome blocks new
 *    operations until the admin refreshes the balances and checks them.
 */
@Component({
  selector: 'app-admin-transaction',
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
  templateUrl: './admin-transaction.html',
  styleUrl: './admin-transaction.css',
})
export class AdminTransaction {
  private readonly session = inject(SessionService);
  private readonly transactions = inject(AdminTransactionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  protected readonly operation: AdminOperation = toOperation(this.route.snapshot.data['operation']);
  protected readonly text = OPERATIONS[this.operation];
  protected readonly isTransfer = this.operation === 'transfer';
  protected readonly routes = APP_ROUTES.admin;
  protected readonly formatBalance = formatBalance;

  /** The account named in the link (?accountId=), only a suggestion: it is re-checked. */
  private readonly requestedId = this.route.snapshot.queryParamMap.get('accountId');

  protected readonly loadState = signal<LoadState>('loading');
  private readonly accounts = signal<Account[]>([]);
  /** APPROVED accounts with a valid ID and type. Ownership is not a condition for admins. */
  protected readonly eligible = computed(() =>
    getEligibleAccounts(this.accounts(), this.text.action),
  );

  protected readonly sourceId = signal('');
  protected readonly destinationId = signal('');
  protected readonly source = computed(() => this.find(this.sourceId()));
  protected readonly destination = computed(() => this.find(this.destinationId()));
  protected readonly amountText = signal('');
  /** Errors appear only after the first submit, not while the admin is still typing. */
  protected readonly showErrors = signal(false);
  protected readonly submission = signal<Submission>({ state: 'idle' });
  protected readonly saving = computed(() => this.submission().state === 'saving');
  /** After an unknown outcome, nothing new may be sent until the balances are reloaded. */
  protected readonly blocked = computed(() => this.submission().state === 'unknown');

  private readonly amount = computed(() => parseAmount(this.amountText()));

  protected readonly sourceErrors = computed(() =>
    this.source()
      ? []
      : [this.isTransfer ? 'Choose the account to transfer from.' : 'Choose an account.'],
  );

  protected readonly destinationErrors = computed((): string[] => {
    if (!this.isTransfer) return [];
    const destination = this.destination();
    if (!destination) return ['Choose the account to transfer to.'];
    if (destination.id === this.source()?.id) return [TRANSACTION_MESSAGES.sameAccount];
    return [];
  });

  protected readonly amountErrors = computed((): string[] => {
    const amount = this.amount();
    if (!amount.valid) return [amount.message];
    const sourceBalance = this.source()?.balanceCents ?? null;
    // Unknown balances can't be checked here; the backend still checks them.
    if (sourceBalance !== null && this.operation !== 'deposit' && amount.value > sourceBalance) {
      return [`Insufficient funds. The available balance is ${formatBalance(sourceBalance)}.`];
    }
    if (
      sourceBalance !== null &&
      this.operation === 'deposit' &&
      sourceBalance + amount.value > MAX_AMOUNT_CENTS
    ) {
      return ['This deposit would exceed the maximum account balance.'];
    }
    const destinationBalance = this.isTransfer ? (this.destination()?.balanceCents ?? null) : null;
    if (destinationBalance !== null && destinationBalance + amount.value > MAX_AMOUNT_CENTS) {
      return ['This transfer would exceed the maximum balance of the receiving account.'];
    }
    return [];
  });

  /** Why the account from the link isn't selected. */
  protected readonly requestedProblem = computed(() => {
    const id = this.requestedId;
    if (id === null || this.loadState() !== 'loaded') return null;
    if (this.find(id)) return null;
    const which = /^[1-9]\d{0,18}$/.test(id) ? `Account ${id}` : 'The account in the link';
    return `${which} can't be used for this ${this.text.noun}. Only approved accounts are listed.`;
  });

  private formAdmin = this.session.user();
  private loading?: Subscription;
  private pending?: Subscription;

  constructor() {
    // A different sign-in (or sign-out) starts over: nothing from the last session is reused.
    effect((onCleanup) => {
      const user = this.session.user();
      onCleanup(() => {
        this.loading?.unsubscribe();
        this.pending?.unsubscribe();
      });
      untracked(() => {
        this.formAdmin = user;
        this.accounts.set([]);
        this.resetForm();
        this.sourceId.set('');
        this.destinationId.set('');
        this.loadState.set('loading');
        if (user?.role === 'ADMIN') this.load();
      });
    });
  }

  /** (Re)loads every account and balance. Never sends a transaction. */
  protected load() {
    if (this.saving()) return;
    this.loading?.unsubscribe();
    this.loadState.set('loading');
    const admin = this.session.user();
    this.loading = this.transactions
      .getAccounts({ handleErrorInline: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (accounts) => {
          if (this.session.user() !== admin) return;
          if (this.blocked()) this.resetForm();
          this.accounts.set(accounts);
          this.loadState.set('loaded');
          this.selectDefaults();
        },
        error: () => {
          if (this.session.user() !== admin) return;
          this.accounts.set([]);
          this.loadState.set('error');
        },
      });
  }

  protected chooseSource(event: Event) {
    this.clearPreviousResult();
    this.sourceId.set((event.target as HTMLSelectElement).value);
  }

  protected chooseDestination(event: Event) {
    this.clearPreviousResult();
    this.destinationId.set((event.target as HTMLSelectElement).value);
  }

  protected typeAmount(event: Event) {
    this.clearPreviousResult();
    this.amountText.set((event.target as HTMLInputElement).value);
  }

  /** First step: check the form, then show the confirmation summary. Sends nothing. */
  protected review(event: Event) {
    event.preventDefault();
    if (this.saving() || this.blocked() || this.loadState() !== 'loaded') return;
    this.clearPreviousResult();
    this.showErrors.set(true);
    const source = this.source();
    const amount = this.amount();
    const errors = [...this.sourceErrors(), ...this.destinationErrors(), ...this.amountErrors()];
    if (!source || !amount.valid || errors.length) return;
    const destination = this.isTransfer ? this.destination() : null;
    this.submission.set({
      state: 'confirm',
      sourceId: source.id,
      destinationId: destination?.id ?? null,
      amountCents: amount.value,
      summary: this.summary(source, destination, amount.value),
    });
  }

  protected cancel() {
    if (this.submission().state === 'confirm') this.submission.set({ state: 'idle' });
  }

  /** Second step: the admin confirmed. Sends the one request to the admin endpoint. */
  protected confirm() {
    const request = this.submission();
    const admin = this.session.user();
    if (request.state !== 'confirm' || admin?.role !== 'ADMIN' || admin !== this.formAdmin) return;
    this.submission.set({ state: 'saving' });

    const options = { handleErrorInline: true };
    let call: Observable<Account>;
    if (this.operation === 'transfer' && request.destinationId !== null) {
      call = this.transactions.transfer(
        {
          sourceAccountId: request.sourceId,
          destinationAccountId: request.destinationId,
          amountCents: request.amountCents,
        },
        options,
      );
    } else {
      const input = { accountId: request.sourceId, amountCents: request.amountCents };
      call =
        this.operation === 'deposit'
          ? this.transactions.deposit(input, options)
          : this.transactions.withdraw(input, options);
    }

    this.pending = call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (account) => {
        if (this.session.user() !== admin) return;
        this.accounts.update((list) =>
          list.map((existing) => (existing.id === account.id ? account : existing)),
        );
        this.amountText.set('');
        this.showErrors.set(false);
        this.submission.set({
          state: 'success',
          accountId: account.id,
          message: this.successMessage(request, account),
        });
        // Reload so every balance on the page, including a transfer's receiving account,
        // comes from the server.
        this.load();
      },
      error: (error: unknown) => {
        if (this.session.user() !== admin) return;
        this.submission.set(this.failure(error));
      },
    });
  }

  private summary(source: Account, destination: Account | null, cents: number): string {
    const amount = formatBalance(cents);
    if (destination) {
      return (
        `Transfer ${amount} from account ${source.id} (balance ${formatBalance(source.balanceCents)}) ` +
        `to account ${destination.id} (balance ${formatBalance(destination.balanceCents)})?`
      );
    }
    const preposition = this.operation === 'deposit' ? 'to' : 'from';
    return `${this.text.label} ${amount} ${preposition} account ${source.id}? Current balance: ${formatBalance(source.balanceCents)}.`;
  }

  private successMessage(request: Request, account: Account): string {
    const amount = formatBalance(request.amountCents);
    const balance = formatBalance(account.balanceCents);
    if (request.destinationId !== null) {
      return `${amount} transferred from account ${account.id} to account ${request.destinationId}. New balance of account ${account.id}: ${balance}.`;
    }
    const preposition = this.operation === 'deposit' ? 'to' : 'from';
    return `${amount} ${this.text.done} ${preposition} account ${account.id}. New balance: ${balance}.`;
  }

  private failure(error: unknown): Submission {
    const { noun, done } = this.text;
    if (isOutcomeUnknown(error)) {
      return {
        state: 'unknown',
        message: `We couldn't confirm whether the ${noun} went through. Refresh the balances and check them before doing anything else.`,
      };
    }
    if (error instanceof ApiError && error.status === 404) {
      return {
        state: 'refused',
        message: `An account in this ${noun} no longer exists. Refresh and choose again. Nothing was ${done}.`,
      };
    }
    if (error instanceof ApiError && error.status === 400) {
      return {
        state: 'refused',
        message: `The bank did not accept this ${noun}. Check the amount and the accounts' statuses and balances, then try again. Nothing was ${done}.`,
      };
    }
    return {
      state: 'refused',
      message:
        error instanceof ApiError ? error.message : 'Something went wrong. Please try again.',
    };
  }

  private find(id: string): Account | null {
    return this.eligible().find((account) => account.id === id) ?? null;
  }

  private resetForm() {
    this.submission.set({ state: 'idle' });
    this.amountText.set('');
    this.showErrors.set(false);
  }

  private clearPreviousResult() {
    const state = this.submission().state;
    if (state === 'success' || state === 'refused') this.submission.set({ state: 'idle' });
  }

  // Keep choices that are still eligible; otherwise use the link's account as the source.
  private selectDefaults() {
    if (!this.find(this.sourceId())) {
      const id = this.requestedId;
      this.sourceId.set(id !== null && this.find(id) ? id : '');
    }
    if (!this.find(this.destinationId())) this.destinationId.set('');
  }
}

function toOperation(value: unknown): AdminOperation {
  return value === 'withdraw' || value === 'transfer' ? value : 'deposit';
}

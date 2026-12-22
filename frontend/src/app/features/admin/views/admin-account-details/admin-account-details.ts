import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map, type Subscription } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { SessionService } from '../../../../core/services/session.service';
import { AccountCard } from '../../../../shared/components/account-card/account-card';
import { ConfirmationDialog } from '../../../../shared/components/confirmation-dialog/confirmation-dialog';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { SuccessMessage } from '../../../../shared/components/success-message/success-message';
import { toAccountCardData, type Account } from '../../../accounts/models/account.model';
import { formatDate } from '../../../accounts/views/account-details/account-details';
import { isOutcomeUnknown } from '../../../transactions/utils/transaction-validation.utils';
import { AdminAccountService } from '../../services/admin-account.service';
import { getCancellationAvailability } from '../../utils/account-cancellation.utils';

type LoadState = 'loading' | 'loaded' | 'invalid' | 'not-found' | 'error';

type Cancellation =
  | { state: 'idle' | 'confirm' | 'saving' }
  | { state: 'success' | 'refused' | 'unknown'; message: string };

const STATUS_LABELS: Readonly<Record<string, string>> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  DENIED: 'Denied',
  CANCELLED: 'Cancelled',
};

/**
 * /admin/accounts/:id: one account (GET /api/v1/bank/accounts/{id}), whoever owns it, with
 * its review details and, when allowed, cancellation.
 *
 * Cancellation is offered only for PENDING or APPROVED accounts with a $0.00 balance. It
 * asks for confirmation, then sends one POST /api/v1/bank/accounts/{id}/cancel and shows
 * the status the server returned. The account is then reloaded. If the server refuses
 * (the account changed meanwhile) or the outcome is unknown, the page says so and never
 * resends.
 */
@Component({
  selector: 'app-admin-account-details',
  standalone: true,
  imports: [
    RouterLink,
    AccountCard,
    ConfirmationDialog,
    EmptyState,
    ErrorMessage,
    LoadingSpinner,
    SuccessMessage,
  ],
  templateUrl: './admin-account-details.html',
  styleUrl: './admin-account-details.css',
})
export class AdminAccountDetails {
  private readonly service = inject(AdminAccountService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly routes = APP_ROUTES.admin;
  protected readonly formatDate = formatDate;

  /** The ID from the URL, kept as text so no digit is lost. */
  protected readonly accountId = signal('');
  protected readonly state = signal<LoadState>('loading');
  protected readonly account = signal<Account | null>(null);
  protected readonly errorMessage = signal('');
  protected readonly cancellation = signal<Cancellation>({ state: 'idle' });

  protected readonly card = computed(() => {
    const account = this.account();
    return account ? toAccountCardData(account) : null;
  });
  protected readonly availability = computed(() => getCancellationAvailability(this.account()));
  protected readonly isLoading = computed(() => this.state() === 'loading');
  protected readonly saving = computed(() => this.cancellation().state === 'saving');
  /** After an unknown outcome, cancellation stays off until the account is reloaded. */
  protected readonly blocked = computed(() => this.cancellation().state === 'unknown');

  private formAdmin = this.session.user();
  private request?: Subscription;
  private pending?: Subscription;

  constructor() {
    // Angular reuses this page when only the :id changes.
    inject(ActivatedRoute)
      .paramMap.pipe(
        map((params) => params.get('id') ?? ''),
        takeUntilDestroyed(),
      )
      .subscribe((id) => {
        this.pending?.unsubscribe();
        this.accountId.set(id);
        this.account.set(null);
        this.cancellation.set({ state: 'idle' });
        this.load();
      });

    // A different sign-in starts over: nothing from the previous session is reused.
    effect(() => {
      const user = this.session.user();
      untracked(() => {
        if (user === this.formAdmin) return;
        this.formAdmin = user;
        this.pending?.unsubscribe();
        this.account.set(null);
        this.cancellation.set({ state: 'idle' });
        this.load();
      });
    });
    this.destroyRef.onDestroy(() => {
      this.request?.unsubscribe();
      this.pending?.unsubscribe();
    });
  }

  /** Loads the account again. Ignored while a cancellation is being sent. */
  protected refresh(): void {
    if (this.saving()) return;
    this.load();
  }

  protected askToCancel(): void {
    if (this.saving() || this.blocked() || !this.availability().allowed || this.isLoading()) return;
    this.cancellation.set({ state: 'confirm' });
  }

  protected keepAccount(): void {
    if (this.cancellation().state === 'confirm') this.cancellation.set({ state: 'idle' });
  }

  /** The admin confirmed: send the one cancellation request. */
  protected confirmCancel(): void {
    const account = this.account();
    const admin = this.session.user();
    if (
      this.cancellation().state !== 'confirm' ||
      !account ||
      admin?.role !== 'ADMIN' ||
      admin !== this.formAdmin
    ) {
      return;
    }
    this.cancellation.set({ state: 'saving' });
    this.pending = this.service.cancelAccount(account.id, { handleErrorInline: true }).subscribe({
      next: (result) => {
        if (this.session.user() !== admin || result.id !== this.accountId()) return;
        this.account.set(result);
        const status = STATUS_LABELS[result.status] ?? 'Unknown';
        this.cancellation.set({
          state: result.status === 'CANCELLED' ? 'success' : 'refused',
          message: `Account ${result.id} is now ${status}.`,
        });
        // Reload so everything on the page comes from the server's current record.
        this.load();
      },
      error: (error: unknown) => {
        if (this.session.user() !== admin) return;
        const result = failure(error, account.id);
        this.cancellation.set(result);
        // A refusal means the page was out of date: show the account as it is now. After an
        // unknown outcome the admin refreshes on purpose, so the page never acts on its own.
        if (result.state === 'refused') this.load();
      },
    });
  }

  private load(): void {
    this.request?.unsubscribe();
    const id = this.accountId();
    const admin = this.session.user();
    if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) {
      this.state.set('invalid');
      return;
    }
    if (admin?.role !== 'ADMIN') {
      this.state.set('loading');
      return;
    }
    this.state.set('loading');
    this.errorMessage.set('');
    this.request = this.service.getAccount(id, { handleErrorInline: true }).subscribe({
      next: (account) => {
        if (this.session.user() !== admin || id !== this.accountId()) return;
        this.account.set(account);
        this.state.set('loaded');
        if (this.blocked()) this.cancellation.set({ state: 'idle' });
      },
      error: (error: unknown) => {
        if (this.session.user() !== admin || id !== this.accountId()) return;
        this.account.set(null);
        if (error instanceof ApiError && error.status === 404) {
          this.state.set('not-found');
        } else if (error instanceof ApiError && error.status === 400) {
          this.state.set('invalid');
        } else {
          this.errorMessage.set(
            error instanceof ApiError ? error.message : 'The account could not be loaded.',
          );
          this.state.set('error');
        }
      },
    });
  }
}

function failure(error: unknown, id: string): Cancellation {
  if (isOutcomeUnknown(error)) {
    return {
      state: 'unknown',
      message: `We couldn't confirm whether account ${id} was cancelled. Refresh to check its status before trying again.`,
    };
  }
  if (error instanceof ApiError && error.status === 400) {
    return {
      state: 'refused',
      message: `The bank did not cancel account ${id}. Its status or balance may have changed: only pending or approved accounts with a $0.00 balance can be cancelled. Refresh to see the current details.`,
    };
  }
  if (error instanceof ApiError && error.status === 404) {
    return {
      state: 'refused',
      message: `Account ${id} no longer exists. Nothing was cancelled.`,
    };
  }
  return {
    state: 'refused',
    message: error instanceof ApiError ? error.message : 'Something went wrong. Please try again.',
  };
}

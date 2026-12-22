import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { SessionService } from '../../../../core/services/session.service';
import { AccountCard } from '../../../../shared/components/account-card/account-card';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { AccountFilters } from '../../../accounts/components/account-filters/account-filters';
import {
  DEFAULT_ACCOUNT_FILTER,
  type AccountFilter,
} from '../../../accounts/models/account-filter.model';
import { toAccountCardData, type Account } from '../../../accounts/models/account.model';
import { filterAccounts } from '../../../accounts/utils/account-filter.utils';
import { AdminAccountService } from '../../services/admin-account.service';
import { canCancelAccount } from '../../utils/account-cancellation.utils';

type LoadState = 'loading' | 'loaded' | 'error';

/**
 * /admin/accounts: every bank account, whoever owns it (GET /api/v1/bank/accounts).
 * Read-only: search and filters run in the browser, and cancellation happens on the
 * details page so it always works from that account's current server record.
 */
@Component({
  selector: 'app-admin-account-list',
  standalone: true,
  imports: [RouterLink, AccountCard, AccountFilters, EmptyState, ErrorMessage, LoadingSpinner],
  templateUrl: './admin-account-list.html',
  styleUrl: './admin-account-list.css',
})
export class AdminAccountList {
  private readonly service = inject(AdminAccountService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly routes = APP_ROUTES.admin;
  protected readonly state = signal<LoadState>('loading');
  protected readonly accounts = signal<readonly Account[]>([]);
  protected readonly errorMessage = signal('');

  /** Search and filters: in memory only, reset when a different person signs in. */
  protected readonly criteria = linkedSignal({
    source: this.session.user,
    computation: (): AccountFilter => ({ ...DEFAULT_ACCOUNT_FILTER }),
  });

  protected readonly items = computed(() =>
    filterAccounts(this.accounts(), this.criteria()).map((account) => ({
      account,
      card: toAccountCardData(account),
      cancellable: canCancelAccount(account),
    })),
  );

  protected readonly isLoading = computed(() => this.state() === 'loading');

  private request?: Subscription;

  constructor() {
    effect(() => {
      const user = this.session.user();
      untracked(() => {
        this.request?.unsubscribe();
        this.accounts.set([]);
        if (user?.role === 'ADMIN') this.load();
      });
    });
    this.destroyRef.onDestroy(() => this.request?.unsubscribe());
  }

  /** Loads every account again. Ignored while a request is already running. */
  protected refresh(): void {
    if (this.request && !this.request.closed) return;
    this.load();
  }

  protected resetFilters(): void {
    this.criteria.set({ ...DEFAULT_ACCOUNT_FILTER });
  }

  private load(): void {
    const admin = this.session.user();
    this.state.set('loading');
    this.errorMessage.set('');
    this.request = this.service.getAccounts({ handleErrorInline: true }).subscribe({
      next: (accounts) => {
        if (this.session.user() !== admin) return;
        this.accounts.set(accounts);
        this.state.set('loaded');
      },
      error: (error: unknown) => {
        if (this.session.user() !== admin) return;
        // A failed request is never shown as "no accounts".
        this.accounts.set([]);
        this.errorMessage.set(
          error instanceof ApiError ? error.message : 'The accounts could not be loaded.',
        );
        this.state.set('error');
      },
    });
  }
}

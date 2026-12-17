import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Subscription } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { AccountCard } from '../../../../shared/components/account-card/account-card';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { AccountFilters } from '../../components/account-filters/account-filters';
import { DEFAULT_ACCOUNT_FILTER, type AccountFilter } from '../../models/account-filter.model';
import { allowsBankingOperations } from '../../models/account-status.model';
import { toAccountCardData, type Account } from '../../models/account.model';
import { AccountService } from '../../services/account.service';
import { filterAccounts } from '../../utils/account-filter.utils';

/** loading = a request is running; loaded = the last request succeeded; error = it failed. */
type LoadState = 'loading' | 'loaded' | 'error';

/**
 * /customer/accounts: every bank account the signed-in customer can access.
 * It only displays data and links to other pages; it never moves money.
 */
@Component({
  selector: 'app-account-list',
  standalone: true,
  imports: [RouterLink, AccountCard, AccountFilters, EmptyState, ErrorMessage, LoadingSpinner],
  templateUrl: './account-list.html',
  styleUrl: './account-list.css',
})
export class AccountList {
  private readonly accountService = inject(AccountService);
  private readonly router = inject(Router);

  protected readonly routes = APP_ROUTES.customer;
  protected readonly state = signal<LoadState>('loading');
  protected readonly accounts = signal<readonly Account[]>([]);
  protected readonly errorMessage = signal('');

  /**
   * Search and filter criteria. Kept in memory only (never in browser storage), kept
   * across refreshes, and gone when the page closes, e.g. on logout.
   */
  protected readonly criteria = signal<AccountFilter>({ ...DEFAULT_ACCOUNT_FILTER });

  /** The matching accounts to render, each with the data the shared account card needs. */
  protected readonly items = computed(() =>
    filterAccounts(this.accounts(), this.criteria()).map((account) => ({
      account,
      card: toAccountCardData(account),
      canTransact: allowsBankingOperations(account.status),
    })),
  );

  protected readonly isLoading = computed(() => this.state() === 'loading');

  private request?: Subscription;

  constructor() {
    this.load();
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
  }

  /** Loads the accounts again. Ignored while a request is already running. */
  refresh(): void {
    this.load();
  }

  protected resetFilters(): void {
    this.criteria.set({ ...DEFAULT_ACCOUNT_FILTER });
  }

  protected applyForAccount(): void {
    void this.router.navigateByUrl(this.routes.applications);
  }

  private load(): void {
    if (this.request && !this.request.closed) {
      return;
    }
    let received = false;
    this.state.set('loading');
    this.errorMessage.set('');

    this.request = this.accountService.getAccounts().subscribe({
      next: (accounts) => {
        received = true;
        this.accounts.set(accounts);
        this.state.set('loaded');
      },
      error: (error: unknown) => {
        // Never show old or empty data after a failure: a failed request is not "no accounts".
        this.accounts.set([]);
        this.errorMessage.set(
          error instanceof ApiError ? error.message : 'Your accounts could not be loaded.',
        );
        this.state.set('error');
      },
      complete: () => {
        // The service drops a response that arrived after the user changed.
        if (!received) {
          this.accounts.set([]);
          this.errorMessage.set('Your session changed. Refresh to load your accounts.');
          this.state.set('error');
        }
      },
    });
  }
}
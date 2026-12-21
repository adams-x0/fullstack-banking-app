import { Component, computed, DestroyRef, inject, linkedSignal, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import {
  CUSTOMER_DESTINATIONS,
  FINANCIAL_LINKS,
} from '../../../../core/constants/customer-destinations';
import { ADMIN_DESTINATIONS, ADMIN_FINANCIAL_LINKS } from '../../../../core/constants/admin-destinations';
import type { Subscription } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { SessionService } from '../../../../core/services/session.service';
import { AccountCard } from '../../../../shared/components/account-card/account-card';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { AccountOwnershipInfo } from '../../../accounts/components/account-ownership/account-ownership';
import { toAccountCardData, type Account } from '../../../accounts/models/account.model';
import { AccountService } from '../../../accounts/services/account.service';
import { getAccountActions } from '../../../accounts/utils/account-eligibility.utils';
import { AdminService } from '../../services/admin-service';

type LoadState = 'loading' | 'loaded' | 'invalid' | 'unavailable' | 'error';

const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

/** A server date as text for the screen: "Dec 1, 2026", or "Not available" when missing or invalid. */
export function formatDate(value: string | null): string {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? dateFormat.format(date) : 'Not available';
}

@Component({
  selector: 'app-account-details',
  standalone: true,
  imports: [
    RouterLink,
    AccountCard,
    AccountOwnershipInfo,
    EmptyState,
    ErrorMessage,
    LoadingSpinner,
  ],
  templateUrl: './account-details.html',
  styleUrl: './account-details.css',
})
export class AccountDetails {
  private readonly accountService = inject(AccountService);
  private readonly router = inject(Router);
  private readonly session = inject(SessionService);
  private readonly adminService = inject(AdminService)

  private readonly destinations = inject(ADMIN_DESTINATIONS);
  protected readonly transactions = ADMIN_FINANCIAL_LINKS.filter((link) =>
    this.destinations.transactions.includes(link.action),
  );
  protected readonly routes : any = APP_ROUTES.admin; //TODO: hope changing it away from read only and implicitly typed isn't bad
  protected readonly formatDate = formatDate;

  /** The ID from the URL, kept as text so no digit is ever lost. */
  protected readonly accountId = signal('');
  protected readonly state = signal<LoadState>('loading');
  protected readonly account = linkedSignal({
    source: this.session.user,
    computation: (): Account | null => null,
  });
  protected readonly errorMessage = signal('');

  protected readonly card = computed(() => {
    const account = this.account();
    return account ? toAccountCardData(account) : null;
  });
  /** Which actions this account allows, re-checked whenever the account is (re)loaded. */
  protected readonly actions = computed(() => getAccountActions(this.account()));
  protected readonly currentUserId = computed(() => this.session.user()?.userId ?? null);
  protected readonly isLoading = computed(() => this.state() === 'loading');

  private request?: Subscription;

  constructor() {
    // Angular reuses this page when only the :id changes, so listen for every new ID.
    inject(ActivatedRoute)
      .paramMap.pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.accountId.set(params.get('id') ?? '');
        this.load(true);
      });
    inject(DestroyRef).onDestroy(() => this.request?.unsubscribe());
    /*
    this.session.getRole().subscribe({
      next: (x) => {
        if (x == 'ADMIN') {
          this.routes = APP_ROUTES.admin;
          this.destinations = inject(ADMIN_DESTINATIONS);
          this.transactions = ADMIN_FINANCIAL_LINKS.filter((link) =>
            this.destinations.transactions.includes(link.action),
          );
        }
      }
    });
    */
  }

  refresh(): void {
    this.load(false);
  }

  protected backToAccounts(): void {
    void this.router.navigateByUrl(this.routes.accounts);
  }

  /**
   * newAccount = true: the URL now points at a different account, so cancel the old
   * request and clear the old details first. A refresh of the same account is
   * ignored while one is already running.
   */
  private load(newAccount: boolean): void {
    if (newAccount) {
      this.request?.unsubscribe();
      this.account.set(null);
    } else if (this.request && !this.request.closed) {
      return;
    }

    let received = false;
    this.state.set('loading');
    this.errorMessage.set('');
    this.request = this.accountService.getAccountById(this.accountId()).subscribe({
      next: (account) => {
        received = true;
        this.account.set(account);
        this.state.set('loaded');
      },
      error: (error: unknown) => {
        this.account.set(null);
        this.showError(error);
      },
      complete: () => {
        if (!received) {
          this.account.set(null);
          this.errorMessage.set('Your session changed. Refresh to load this account.');
          this.state.set('error');
        }
      },
    });
  }

  private showError(error: unknown): void {
    if (error instanceof ApiError && error.status === 400) {
      this.state.set('invalid');
    } else if (error instanceof ApiError && error.status === 404) {
      // "Not found" and "not yours" look the same on purpose.
      this.state.set('unavailable');
    } else {
      this.errorMessage.set(
        error instanceof ApiError ? error.message : 'This account could not be loaded.',
      );
      this.state.set('error');
    }
  }

  cancelAccount(id : number | String) {
    //window.alert('cancellation sent')

    //this.adminService.cancelAccount(id)
    this.adminService.cancelAccount(id as number).subscribe({
      next: () => {
        window.alert("Successfully Cancelled Account");
        //window.alert(x.toString());
        //window.alert(JSON.stringify(x));
      },
      error: (x) => {
        //window.alert("error");
        window.alert(x.toString());
        //window.alert(x);
      }
    })
  }

  canCancel() : boolean{
    return (this.account()?.status == "APPROVED" || this.account()?.status == "PENDING") && this.account()?.balanceCents == 0;
  }
}

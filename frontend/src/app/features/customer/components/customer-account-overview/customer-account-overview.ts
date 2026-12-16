import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { AccountCard } from '../../../../shared/components/account-card/account-card';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { toAccountCardData } from '../../../accounts/models/account.model';
import type { DashboardAccounts } from '../../dashboard-accounts';

@Component({
  selector: 'app-customer-account-overview',
  standalone: true,
  imports: [RouterLink, AccountCard, EmptyState, LoadingSpinner],
  templateUrl: './customer-account-overview.html',
  styleUrl: './customer-account-overview.css',
})
export class CustomerAccountOverview {
  readonly summary = input.required<DashboardAccounts>();
  readonly retry = output<void>();
  protected readonly accountsUrl = APP_ROUTES.customer.accounts;
  protected readonly preview = computed(() => {
    const data = this.summary();
    return data.state === 'loaded' ? data.accounts.slice(0, 3).map(toAccountCardData) : [];
  });
}

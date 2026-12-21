/*import { Component } from '@angular/core';

@Component({
  imports: [],

  styleUrl: './admin-account-overview.css',

})
*/
import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isApprovedAccount } from '../../../accounts/utils/account-eligibility.utils';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { AccountCard } from '../../../../shared/components/account-card/account-card';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { toAccountCardData } from '../../../accounts/models/account.model';
//import type { DashboardAccounts } from '../../dashboard-accounts';
import type { DashboardAccounts } from '../../../customer/dashboard-accounts';

@Component({
  selector: 'app-admin-account-overview',
  standalone: true,
  imports: [RouterLink, AccountCard, EmptyState, LoadingSpinner],
  templateUrl: './admin-account-overview.html',
  styleUrl: '../../../customer/components/customer-account-overview/customer-account-overview.css',
})
export class AdminAccountOverview {
  readonly summary = input.required<DashboardAccounts>();
  readonly retry = output<void>();
  protected readonly accountsUrl = APP_ROUTES.admin.accounts;
  protected readonly includesSharedBalance = computed(() => {
    const data = this.summary();
    return (
      data.state === 'loaded' &&
      data.accounts.some((a) => a.type === 'JOINT' && isApprovedAccount(a))
    );
  });
  protected readonly preview = computed(() => {
    const data = this.summary();
    return data.state === 'loaded' ? data.accounts.slice(0, 3).map(toAccountCardData) : [];
  });
}

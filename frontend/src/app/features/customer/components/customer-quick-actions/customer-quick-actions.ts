import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { Icon } from '../../../../shared/components/icon/icon';
import type { DashboardAccounts } from '../../dashboard-accounts';

@Component({
  selector: 'app-customer-quick-actions',
  standalone: true,
  imports: [RouterLink, Icon],
  templateUrl: './customer-quick-actions.html',
  styleUrl: './customer-quick-actions.css',
})
export class CustomerQuickActions {
  readonly summary = input.required<DashboardAccounts>();
  protected readonly accountsUrl = APP_ROUTES.customer.accounts;
  protected readonly invitationsUrl = APP_ROUTES.customer.invitations;
  // These destinations still resolve to RouteUnavailable.
  protected readonly unavailable = [
    { icon: 'deposit', label: 'Deposit', financial: true },
    { icon: 'withdraw', label: 'Withdraw', financial: true },
    { icon: 'transfer', label: 'Transfer', financial: true },
    { icon: 'file-plus', label: 'Apply for an individual account' },
    { icon: 'users', label: 'Apply for a joint account' },
  ];
}

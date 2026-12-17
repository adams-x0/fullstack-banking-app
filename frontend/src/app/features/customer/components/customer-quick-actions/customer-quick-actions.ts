import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { Icon } from '../../../../shared/components/icon/icon';
import type { FinancialAction } from '../../../accounts/models/account-action.model';
import { getCollectionAvailability } from '../../../accounts/utils/account-eligibility.utils';
import type { DashboardAccounts } from '../../dashboard-accounts';

const FINANCIAL_LINKS: readonly {
  action: FinancialAction;
  icon: string;
  label: string;
  url: string;
}[] = [
  { action: 'DEPOSIT', icon: 'deposit', label: 'Deposit', url: APP_ROUTES.customer.deposit },
  { action: 'WITHDRAW', icon: 'withdraw', label: 'Withdraw', url: APP_ROUTES.customer.withdraw },
  { action: 'TRANSFER', icon: 'transfer', label: 'Transfer', url: APP_ROUTES.customer.transfer },
];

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
  protected readonly applicationsUrl = APP_ROUTES.customer.applications;
  protected readonly invitationsUrl = APP_ROUTES.customer.invitations;
  // Enable destinations individually as the transaction views replace their placeholders.
  readonly availableTransactions = input<readonly FinancialAction[]>([]);

  /** Deposit, withdraw and transfer, each checked with the shared account eligibility rules. */
  protected readonly financial = computed(() => {
    const data = this.summary();
    const accounts = data.state === 'loaded' ? data.accounts : null;
    return FINANCIAL_LINKS.map((link) => ({
      ...link,
      implemented: this.availableTransactions().includes(link.action),
      availability: getCollectionAvailability(data.state, accounts, link.action),
    }));
  });

  /** Why the money actions are unavailable; null when they are available. */
  protected readonly restriction = computed(
    () => this.financial().find((link) => !link.availability.allowed)?.availability.reason ?? null,
  );

  // These destinations still resolve to RouteUnavailable.
  protected readonly unavailable = [
    { icon: 'file-plus', label: 'Apply for an individual account' },
    { icon: 'users', label: 'Apply for a joint account' },
  ];
}

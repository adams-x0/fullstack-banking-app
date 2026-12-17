import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { Icon } from '../../../../shared/components/icon/icon';
import {
  APPLICATION_LINKS,
  CUSTOMER_DESTINATIONS,
  FINANCIAL_LINKS,
} from '../../../../core/constants/customer-destinations';
import { getCollectionAvailability } from '../../../accounts/utils/account-eligibility.utils';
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
  protected readonly applicationsUrl = APP_ROUTES.customer.applications;
  protected readonly invitationsUrl = APP_ROUTES.customer.invitations;
  private readonly destinations = inject(CUSTOMER_DESTINATIONS);
  readonly availableTransactions = input(this.destinations.transactions);
  readonly availableApplications = input(this.destinations.applications);
  protected readonly applications = APPLICATION_LINKS;
  protected readonly missingApplications = computed(() =>
    APPLICATION_LINKS.some((link) => !this.availableApplications().includes(link.type)),
  );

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

  protected readonly missingTransactions = computed(() =>
    this.financial().some((link) => !link.implemented),
  );

  /** Why the money actions are unavailable; null when they are available. */
  protected readonly restriction = computed(
    () => this.financial().find((link) => !link.availability.allowed)?.availability.reason ?? null,
  );
}

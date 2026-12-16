import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { SessionService } from '../../../../core/services/session.service';
import { AccountService } from '../../../accounts/services/account.service';
import { CustomerProfileSummary } from '../../components/customer-profile-summary/customer-profile-summary';
import { CustomerAccountOverview } from '../../components/customer-account-overview/customer-account-overview';
import { CustomerQuickActions } from '../../components/customer-quick-actions/customer-quick-actions';
import { PendingApplicationsInvitations } from '../../components/pending-applications-invitations/pending-applications-invitations';
import { summarizeAccounts, type DashboardAccounts } from '../../dashboard-accounts';

@Component({
  selector: 'app-customer-dashboard',
  standalone: true,
  imports: [
    RouterLink,
    CustomerProfileSummary,
    CustomerAccountOverview,
    CustomerQuickActions,
    PendingApplicationsInvitations,
  ],
  templateUrl: './customer-dashboard.html',
  styleUrl: './customer-dashboard.css',
})
export class CustomerDashboard {
  private readonly session = inject(SessionService);
  private readonly service = inject(AccountService);
  protected readonly login = APP_ROUTES.login;
  protected readonly customer = computed(() => {
    const user = this.session.user();
    return user?.role === 'CUSTOMER' ? user : null;
  });

  // An undefined parameter keeps the resource idle. Changing users cancels the previous read.
  protected readonly request = rxResource({
    params: () => this.customer()?.userId,
    stream: () => this.service.getAccounts(),
  });
  protected readonly summary = computed<DashboardAccounts>(() => {
    if (this.request.error()) return { state: 'error' };
    if (!this.request.hasValue()) return { state: 'loading' };
    return summarizeAccounts(this.request.value());
  });
}

import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { SessionService } from '../../../../core/services/session.service';
import { AccountService } from '../../../accounts/services/account.service';
import { pendingInvitations } from '../../../applications/services/pending-invitations';
import { CustomerProfileSummary } from '../../components/customer-profile-summary/customer-profile-summary';
import { CustomerAccountOverview } from '../../components/customer-account-overview/customer-account-overview';
import { CustomerQuickActions } from '../../components/customer-quick-actions/customer-quick-actions';
import {
  PendingApplicationsInvitations,
  type InvitationSummary,
} from '../../components/pending-applications-invitations/pending-applications-invitations';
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
  protected readonly invitationRequest = pendingInvitations().request;
  protected readonly invitations = computed<InvitationSummary>(() => {
    const request = this.invitationRequest;
    const error = request.error();
    if (
      request.status() === 'idle' ||
      (error instanceof ApiError && (error.status === 404 || error.status === 501))
    ) {
      return { state: 'unavailable' };
    }
    if (error) return { state: 'error' };
    if (!request.hasValue()) return { state: 'loading' };
    return { state: 'loaded', pending: request.value() };
  });

  protected readonly request = rxResource({
    params: () => this.customer() ?? undefined,
    stream: () => this.service.getAccounts(),
  });
  protected readonly summary = computed<DashboardAccounts>(() => {
    if (this.request.error()) return { state: 'error' };
    if (!this.request.hasValue()) return { state: 'loading' };
    return summarizeAccounts(this.request.value());
  });
}

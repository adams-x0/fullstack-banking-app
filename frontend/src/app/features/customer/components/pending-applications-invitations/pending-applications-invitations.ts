import { DatePipe, TitleCasePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { AccountStatusBadge } from '../../../../shared/components/account-status-badge/account-status-badge';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import type { PendingInvitation } from '../../../applications/models/invitation.model';
import type { DashboardAccounts } from '../../dashboard-accounts';

export type InvitationSummary =
  | { state: 'unavailable' | 'loading' | 'error' }
  | { state: 'loaded'; pending: readonly PendingInvitation[] };

@Component({
  selector: 'app-pending-applications-invitations',
  standalone: true,
  imports: [DatePipe, TitleCasePipe, RouterLink, AccountStatusBadge, LoadingSpinner, ErrorMessage],
  templateUrl: './pending-applications-invitations.html',
  styleUrl: './pending-applications-invitations.css',
})
export class PendingApplicationsInvitations {
  readonly summary = input.required<DashboardAccounts>();
  readonly invitations = input<InvitationSummary>({ state: 'unavailable' });
  readonly retryInvitations = output<void>();
  protected readonly invitationsUrl = APP_ROUTES.customer.invitations;
  protected readonly applicationsUrl = APP_ROUTES.customer.applications;
  protected readonly accountsUrl = APP_ROUTES.customer.accounts;
}

import { TitleCasePipe } from '@angular/common';
import { Component, computed, inject, linkedSignal } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { SessionService } from '../../../../core/services/session.service';
import { AccountStatusBadge } from '../../../../shared/components/account-status-badge/account-status-badge';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { AccountFilters } from '../../../accounts/components/account-filters/account-filters';
import {
  DEFAULT_ACCOUNT_FILTER,
  type AccountFilter,
} from '../../../accounts/models/account-filter.model';
import { isAccountStatus } from '../../../accounts/models/account-status.model';
import { AccountService } from '../../../accounts/services/account.service';
import { canViewAccountDetails } from '../../../accounts/utils/account-eligibility.utils';
import { filterAccounts } from '../../../accounts/utils/account-filter.utils';
import { formatDate } from '../../../accounts/views/account-details/account-details';

@Component({
  selector: 'app-application-status',
  standalone: true,
  imports: [
    RouterLink,
    TitleCasePipe,
    AccountFilters,
    AccountStatusBadge,
    EmptyState,
    LoadingSpinner,
  ],
  templateUrl: './application-status.html',
  styleUrl: './application-status.css',
})
export class ApplicationStatus {
  private readonly session = inject(SessionService);
  private readonly service = inject(AccountService);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  protected readonly routes = APP_ROUTES.customer;
  protected readonly formatDate = formatDate;
  protected readonly canViewDetails = canViewAccountDetails;
  protected readonly customerId = computed(() => {
    const user = this.session.user();
    return user?.role === 'CUSTOMER' ? user.userId : undefined;
  });
  protected readonly request = rxResource({
    params: this.customerId,
    stream: () => this.service.getAccounts(),
  });
  protected readonly criteria = linkedSignal<AccountFilter>(() => {
    const status = this.query().get('status');
    return { ...DEFAULT_ACCOUNT_FILTER, accountStatus: isAccountStatus(status) ? status : 'ALL' };
  });
  protected readonly applications = computed(() => {
    if (!this.request.hasValue()) return [];
    // An accepted joint owner may be tracking an application submitted by someone else.
    const byId = new Map(this.request.value().map((account) => [account.id, account]));
    return [...byId.values()];
  });
  protected readonly matches = computed(() => filterAccounts(this.applications(), this.criteria()));
}

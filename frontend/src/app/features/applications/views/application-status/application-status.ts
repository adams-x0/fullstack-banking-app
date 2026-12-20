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
import { ROLE_LABELS } from '../../../../core/models/user-role.model';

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
  protected readonly roles = ROLE_LABELS;
  private readonly session = inject(SessionService);
  private readonly service = inject(AccountService);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });
  protected readonly routes = APP_ROUTES.customer;
  protected readonly formatDate = formatDate;
  protected readonly canViewDetails = canViewAccountDetails;
  private readonly customer = computed(() => {
    const user = this.session.user();
    return user?.role === 'CUSTOMER' ? user : undefined;
  }); //TODO: depreciated since any role can see applications, get rid of it?
  private readonly theUser = computed(() => this.session.user() //I can do this because arrow function expression are implicit returns when not in curly brace block, I think
  );
  protected readonly customerId = computed(() => this.customer()?.userId);
  protected readonly request = rxResource({
    params: this.theUser,
    stream: () => this.service.getAccounts(),
  });
  protected readonly criteria = linkedSignal<AccountFilter>(() => {
    const status = this.query().get('status');
    return { ...DEFAULT_ACCOUNT_FILTER, accountStatus: isAccountStatus(status) ? status : 'ALL' };
  });
  protected readonly applications = computed(() => {
    if (!this.request.hasValue()) return [];
    return this.request.value();
  });
  protected readonly matches = computed(() => filterAccounts(this.applications(), this.criteria()));
}

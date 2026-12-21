import { Component, computed, inject } from '@angular/core';
import { SessionService } from '../../../../core/services/session.service';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { RouterLink } from '@angular/router';
import { AdminProfileSummary } from '../../components/admin-profile-summary/admin-profile-summary';
import { summarizeAccounts, type DashboardAccounts } from '../../../customer/dashboard-accounts';
import { rxResource } from '@angular/core/rxjs-interop';
import { AccountService } from '../../../accounts/services/account.service';
import { AdminAccountOverview } from '../../components/admin-account-overview/admin-account-overview';

@Component({
  imports: [RouterLink, AdminProfileSummary, AdminAccountOverview],
  selector: 'app-admin-dashboard',
  styleUrl: './admin-dashboard.css',
  templateUrl: './admin-dashboard.html',
})
export class AdminDashboard {
  private readonly session = inject(SessionService);
  protected readonly login = APP_ROUTES.login;
  protected readonly routes = APP_ROUTES.admin
  private readonly service = inject(AccountService);
  protected readonly admin = computed(() => {
    const user = this.session.user();
    return user?.role === 'ADMIN' ? user : null;
  });


  protected readonly request = rxResource({
    params: () => this.admin() ?? undefined,
    stream: () => this.service.getAccounts(),
  });    
  protected readonly summary = computed<DashboardAccounts>(() => {
    if (this.request.error()) return { state: 'error' };
    if (!this.request.hasValue()) return { state: 'loading' };
    return summarizeAccounts(this.request.value());
  });
}

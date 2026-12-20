import { Component, computed, inject } from '@angular/core';
import { SessionService } from '../../../../core/services/session.service';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { RouterLink } from '@angular/router';
import { AdminProfileSummary } from '../../components/admin-profile-summary/admin-profile-summary';

@Component({
  imports: [RouterLink, AdminProfileSummary],
  selector: 'app-admin-dashboard',
  styleUrl: './admin-dashboard.css',
  templateUrl: './admin-dashboard.html',
})
export class AdminDashboard {
    private readonly session = inject(SessionService);
    protected readonly login = APP_ROUTES.login;
    protected readonly admin = computed(() => {
      const user = this.session.user();
      return user?.role === 'ADMIN' ? user : null;
    });
}

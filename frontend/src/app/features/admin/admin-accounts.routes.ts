import { Routes } from '@angular/router';
import { pageTitle } from '../../core/constants/branding';

/**
 * /admin/accounts: every bank account and account cancellation. The admin area's guards
 * (signed in, role ADMIN) protect both routes, and the views use AdminAccountService
 * (/api/v1/bank/accounts), never the customer AccountService.
 */
export const adminAccountsRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: pageTitle('All accounts'),
    loadComponent: () =>
      import('./views/admin-account-list/admin-account-list').then((m) => m.AdminAccountList),
  },
  {
    path: ':id',
    title: pageTitle('Account details'),
    loadComponent: () =>
      import('./views/admin-account-details/admin-account-details').then(
        (m) => m.AdminAccountDetails,
      ),
  },
];

import { Routes } from '@angular/router';
import { pageTitle } from '../../core/constants/branding';

import { APP_ROUTES } from '../../core/constants/app-routes';

const staffCustomers = () =>
  import('../employee/views/staff-customers/staff-customers').then((m) => m.StaffCustomers);

export const adminRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    title: pageTitle('Administrator dashboard'),
    loadComponent: () =>
      import('./views/admin-dashboard/admin-dashboard').then((m) => m.AdminDashboard),
  },
  {
    path: 'customers',
    title: pageTitle('Customers'),
    data: { customersUrl: APP_ROUTES.admin.customers },
    loadComponent: staffCustomers,
  },
  {
    path: 'customers/:id',
    title: pageTitle('Customer details'),
    data: { customersUrl: APP_ROUTES.admin.customers },
    loadComponent: staffCustomers,
  },
  {
    path: 'accounts',
    loadChildren: () => import('./admin-accounts.routes').then((m) => m.adminAccountsRoutes),
  },
  {
    // The admin parent route requires ADMIN. both areas render the same view.
    path: 'applications',
    title: pageTitle('Application review'),
    loadComponent: () =>
      import('../employee/views/application-review/application-review').then(
        (m) => m.ApplicationReview,
      ),
  },
  {
    path: 'transactions',
    loadChildren: () =>
      import('../transactions/transactions.routes').then((m) => m.adminTransactionsRoutes),
  },
];

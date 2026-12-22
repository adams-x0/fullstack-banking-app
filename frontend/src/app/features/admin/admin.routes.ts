import { Routes } from '@angular/router';
import { pageTitle } from '../../core/constants/branding';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const adminRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', title: 'Administrator dashboard', loadComponent: unavailable },
  { path: 'customers', title: 'Customers', loadComponent: unavailable },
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

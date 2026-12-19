import { Routes } from '@angular/router';
import { pageTitle } from '../../core/constants/branding';

export const customerRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    title: pageTitle('Customer dashboard'),
    loadComponent: () =>
      import('./views/customer-dashboard/customer-dashboard').then((m) => m.CustomerDashboard),
  },
  {
    path: 'accounts',
    loadChildren: () => import('../accounts/accounts.routes').then((m) => m.customerAccountsRoutes),
  },
  {
    path: 'applications',
    loadChildren: () =>
      import('../applications/applications.routes').then((m) => m.applicationsRoutes),
  },
  {
    path: 'invitations',
    title: pageTitle('Joint account invitations'),
    loadComponent: () =>
      import('../applications/views/joint-invitations/joint-invitations').then(
        (m) => m.JointInvitations,
      ),
  },
  {
    path: 'transactions',
    loadChildren: () =>
      import('../transactions/transactions.routes').then((m) => m.customerTransactionsRoutes),
  },
];

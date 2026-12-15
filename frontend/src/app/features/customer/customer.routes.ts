import { Routes } from '@angular/router';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const customerRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', title: 'Customer dashboard', loadComponent: unavailable },
  {
    path: 'accounts',
    loadChildren: () => import('../accounts/accounts.routes').then((m) => m.customerAccountsRoutes),
  },
  {
    path: 'applications',
    loadChildren: () =>
      import('../applications/applications.routes').then((m) => m.applicationsRoutes),
  },
  { path: 'invitations', title: 'Invitations', loadComponent: unavailable },
  {
    path: 'transactions',
    loadChildren: () =>
      import('../transactions/transactions.routes').then((m) => m.transactionsRoutes),
  },
];

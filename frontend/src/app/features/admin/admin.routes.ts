import { Routes } from '@angular/router';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const adminRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', title: 'Administrator dashboard', 
    loadComponent: () =>
      import('./views/admin-dashboard/admin-dashboard').then((m) => m.AdminDashboard), },
  { path: 'customers', title: 'Customers', loadComponent: unavailable },
  {
    path: 'accounts',
    loadChildren: () => import('../accounts/accounts.routes').then((m) => m.accountsRoutes),
  },
  { path: 'applications', title: 'Applications', 
    loadChildren: () =>
      import('../applications/applications.routes').then((m) => m.applicationsRoutes),
  },
  {
    path: 'transactions',
    loadChildren: () =>
      import('../transactions/transactions.routes').then((m) => m.transactionsRoutes),
  },
];

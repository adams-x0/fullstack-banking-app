import { Routes } from '@angular/router';
import  { APP_ROUTES } from '../../core/constants/app-routes';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

const staffCustomers = () =>
  import('../employee/views/staff-customers/staff-customers').then((m) => m.StaffCustomers);

export const adminRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', title: 'Administrator dashboard', 
    loadComponent: () =>
      import('./views/admin-dashboard/admin-dashboard').then((m) => m.AdminDashboard), },
  //{ path: 'customers', title: 'Customers', loadComponent: unavailable },
  {   path: 'customers',
      pathMatch: 'full',
      //title: pageTitle('Customers'),
      data: { customersUrl: APP_ROUTES.admin.customers },
      loadComponent: staffCustomers,
    },
    {
      // The same view uses :id to switch from directory mode to detail mode.
      path: 'customers/:id',
      //title: pageTitle('Customer details'),
      data: { customersUrl: APP_ROUTES.admin.customers },
      loadComponent: staffCustomers,
    },
  {
    path: 'accounts', //TODO: would be nice to include account owner name unlike in the original customer accounts view
    loadChildren: () => import('../accounts/accounts.routes').then((m) => m.accountsRoutes),
  },
  { path: 'applications', title: 'Applications', 
    loadComponent: () =>
      import('./views/application-review/application-review').then((m) => m.ApplicationReview),
  },
  {
    path: 'transactions',
    loadChildren: () =>
      import('../transactions/transactions.routes').then((m) => m.transactionsRoutes),
  },
];

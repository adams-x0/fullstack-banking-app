import { Routes } from '@angular/router';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const accountsRoutes: Routes = [
  { path: '', pathMatch: 'full', title: 'Accounts', 
    loadComponent: () => import('../admin/views/account-list/account-list').then((m) => m.AccountList), //TODO: see if this copying of customer accounts works
  },
  { path: ':id', title: 'Account details', 
    loadComponent: () =>
      import('../admin/views/account-details/account-details').then((m) => m.AccountDetails),
  },
];


/** /customer/accounts: the customer's own accounts (admin keeps accountsRoutes). */
export const customerAccountsRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'My Accounts',
    loadComponent: () => import('./views/account-list/account-list').then((m) => m.AccountList),
  },
  {
    path: ':id',
    title: 'Account Details',
    loadComponent: () =>
      import('./views/account-details/account-details').then((m) => m.AccountDetails),
  },
];

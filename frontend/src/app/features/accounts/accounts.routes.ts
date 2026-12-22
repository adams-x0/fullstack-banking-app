import { Routes } from '@angular/router';

/** /customer/accounts: the customer's own accounts (admin uses adminAccountsRoutes). */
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

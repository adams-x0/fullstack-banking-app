import { Routes } from '@angular/router';
import { pageTitle } from '../../core/constants/branding';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

const accountTransaction = () =>
  import('./views/account-transaction/account-transaction').then((m) => m.AccountTransaction);

/** /admin/transactions: placeholders until the admin workflows exist. */
export const transactionsRoutes: Routes = [ //TODO: see if copying customer transactions has any downsides
  { path: '', pathMatch: 'full', title: 'Transactions', loadComponent: unavailable },
  { path: 'deposit', title: 'Deposit', //TODO: should I use the fancier page title that the customers use?
    data: { operation: 'deposit' },
    loadComponent: accountTransaction },
  { path: 'withdraw', title: 'Withdraw', 
    data: { operation: 'withdraw' },
    loadComponent: accountTransaction },
  { path: 'transfer', title: 'Transfer', 
    /*loadComponent: () =>
      import('../admin/views/admin-transfer/admin-transfer').then((m) => m.AdminTransfer), },*/
    data: { operation: 'transfer' },
    loadComponent: accountTransaction 
  },
];

/** /customer/transactions: the signed-in customer's own money operations (customer guards apply). */
export const customerTransactionsRoutes: Routes = [
  { path: '', pathMatch: 'full', title: 'Transactions', loadComponent: unavailable },
  {
    path: 'deposit',
    title: pageTitle('Deposit'),
    data: { operation: 'deposit' },
    loadComponent: accountTransaction,
  },
  {
    path: 'withdraw',
    title: pageTitle('Withdraw'),
    data: { operation: 'withdraw' },
    loadComponent: accountTransaction,
  },
  { path: 'transfer', title: 'Transfer', loadComponent: unavailable },
];

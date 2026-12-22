import { Routes } from '@angular/router';
import { pageTitle } from '../../core/constants/branding';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

const accountTransaction = () =>
  import('./views/account-transaction/account-transaction').then((m) => m.AccountTransaction);

const adminTransaction = () =>
  import('./views/admin-transaction/admin-transaction').then((m) => m.AdminTransaction);

/**
 * /admin/transactions: administrator money operations on any approved account.
 * The admin area's guards (signed in, role ADMIN) protect every route here, and the views
 * use AdminTransactionService (/api/v1/bank/accounts), never the customer endpoints.
 */
export const adminTransactionsRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: pageTitle('Transactions'),
    loadComponent: () =>
      import('./views/admin-transactions-home/admin-transactions-home').then(
        (m) => m.AdminTransactionsHome,
      ),
  },
  {
    path: 'deposit',
    title: pageTitle('Admin deposit'),
    data: { operation: 'deposit' },
    loadComponent: adminTransaction,
  },
  {
    path: 'withdraw',
    title: pageTitle('Admin withdrawal'),
    data: { operation: 'withdraw' },
    loadComponent: adminTransaction,
  },
  {
    path: 'transfer',
    title: pageTitle('Admin transfer'),
    data: { operation: 'transfer' },
    loadComponent: adminTransaction,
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

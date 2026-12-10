import { Routes } from '@angular/router';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const transactionsRoutes: Routes = [
  { path: '', pathMatch: 'full', title: 'Transactions', loadComponent: unavailable },
  { path: 'deposit', title: 'Deposit', loadComponent: unavailable },
  { path: 'withdraw', title: 'Withdraw', loadComponent: unavailable },
  { path: 'transfer', title: 'Transfer', loadComponent: unavailable },
];

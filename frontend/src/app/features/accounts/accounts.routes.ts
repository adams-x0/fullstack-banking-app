import { Routes } from '@angular/router';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const accountsRoutes: Routes = [
  { path: '', pathMatch: 'full', title: 'Accounts', loadComponent: unavailable },
  { path: ':id', title: 'Account details', loadComponent: unavailable },
];

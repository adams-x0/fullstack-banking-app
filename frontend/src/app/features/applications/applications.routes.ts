import { Routes } from '@angular/router';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const applicationsRoutes: Routes = [
  { path: '', pathMatch: 'full', title: 'Applications', loadComponent: unavailable },
  { path: 'individual', title: 'Individual application', loadComponent: unavailable },
  { path: 'joint', title: 'Joint application', loadComponent: unavailable },
];

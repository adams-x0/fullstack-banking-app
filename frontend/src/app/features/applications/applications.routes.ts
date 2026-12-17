import { Routes } from '@angular/router';
import { pageTitle } from '../../core/constants/branding';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const applicationsRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: pageTitle('Application status'),
    loadComponent: () =>
      import('./views/application-status/application-status').then((m) => m.ApplicationStatus),
  },
  { path: 'individual', title: 'Individual application', loadComponent: unavailable },
  { path: 'joint', title: 'Joint application', loadComponent: unavailable },
];

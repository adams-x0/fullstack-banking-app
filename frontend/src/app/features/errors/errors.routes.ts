import { Routes } from '@angular/router';

const notFound = () => import('./views/not-found/not-found').then((m) => m.NotFound);

export const errorRoutes: Routes = [
  {
    path: 'access-denied',
    title: 'Access denied',
    loadComponent: () => import('./views/access-denied/access-denied').then((m) => m.AccessDenied),
  },
  { path: 'not-found', title: 'Page not found', loadComponent: notFound },
  { path: '**', title: 'Page not found', loadComponent: notFound },
];

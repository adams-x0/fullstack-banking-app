import { Routes } from '@angular/router';
import { pageTitle } from './core/constants/branding';
import { errorRoutes } from './features/errors/errors.routes';

import { employeeGuard, customerGuard, adminGuard } from './core/guards/role-guard';
import { authGuard } from './core/guards/auth-guard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    path: '',
    loadComponent: () =>
      import('./layouts/public-layout/public-layout').then((m) => m.PublicLayout),
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.authRoutes),
  },

  //alex: adding in other paths so I can test them
  {
    path: 'customer', //TODO: should I really use app-routes.ts?
    canActivateChild: [authGuard, customerGuard],
    loadChildren: () => import('./features/customer/customer.routes').then((m) => m.customerRoutes),
  },
  {
    path: 'employee',
    canActivateChild: [authGuard, employeeGuard],
    loadChildren: () => import('./features/employee/employee.routes').then((m) => m.employeeRoutes),
  },
  {
    path: 'admin',
    canActivateChild: [authGuard, adminGuard],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes),
  },

  // Design system reference page (BANK-22). Lazy, so users never download it.
  {
    path: 'style-guide',
    title: pageTitle('Style guide'),
    loadComponent: () =>
      import('./features/style-guide/views/style-guide-view/style-guide-view').then(
        (m) => m.StyleGuideView,
      ),
  },
  // Keep last: errorRoutes ends with the '**' catch-all.
  ...errorRoutes,
];

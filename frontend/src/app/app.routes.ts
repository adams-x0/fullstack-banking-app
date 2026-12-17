import { Routes } from '@angular/router';
import { pageTitle } from './core/constants/branding';
import { errorRoutes } from './features/errors/errors.routes';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    path: '',
    loadComponent: () =>
      import('./layouts/public-layout/public-layout').then((m) => m.PublicLayout),
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.authRoutes),
  },
  {
    path: 'style-guide',
    title: pageTitle('Style guide'),
    loadComponent: () =>
      import('./features/style-guide/views/style-guide-view/style-guide-view').then(
        (m) => m.StyleGuideView,
      ),
  },
  {
    path: '',
    // Mount the role routes inside DashboardLayout so signed-in users
    // get the shared sidebar, header, and logout control.
    loadChildren: () =>
      import('./layouts/dashboard-layout/dashboard-layout.routes').then(
        (m) => m.dashboardLayoutRoutes,
      ),
  },
  // The wildcard lives in errorRoutes, so this stays last.
  ...errorRoutes,
];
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

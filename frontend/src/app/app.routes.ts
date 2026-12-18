import { Routes } from '@angular/router';
import { pageTitle } from './core/constants/branding';
import { errorRoutes } from './features/errors/errors.routes';

/**
 * Top-level route table. The router checks entries in order and uses the first
 * match, so the order below matters.
 *
 * Access control is not defined here. It lives on the mounted branches:
 * - Sign-in pages use `guestGuard` (auth.routes.ts), which sends signed-in
 *   users to their own dashboard.
 * - Role areas use `authGuard` and a role guard (dashboard-layout.routes.ts).
 *
 * Every branch is lazy-loaded, so its code is only downloaded on first visit.
 */
export const routes: Routes = [
  // The site root has no page of its own. `pathMatch: 'full'` limits this to
  // exactly '/', otherwise it would match every URL.
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    // Public pages (/login, /register) share one layout with no sidebar.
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
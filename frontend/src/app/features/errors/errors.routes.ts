import { inject } from '@angular/core';
import { SessionService } from '../../core/services/session.service';
import { Routes } from '@angular/router';

const notFound = () => import('./views/not-found/not-found').then((m) => m.NotFound);

/**
 * Error pages. Spread last in `app.routes.ts` so the `**` wildcard only catches
 * URLs that no other route matched.
 */
export const errorRoutes: Routes = [
  {
    path: 'access-denied',
    title: 'Access denied',
    // Wait for the session check before showing the page. On a fresh load the
    // user signal is empty, and the page needs to know whether someone is
    // signed in and which role they have to offer the right way out.
    resolve: { session: () => inject(SessionService).getUser() },
    loadComponent: () => import('./views/access-denied/access-denied').then((m) => m.AccessDenied),
  },
  { path: 'not-found', title: 'Page not found', loadComponent: notFound },
  // Any unknown URL.
  { path: '**', title: 'Page not found', loadComponent: notFound },
];
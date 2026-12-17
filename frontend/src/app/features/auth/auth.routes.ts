/*
 * SUMMARY (read this first)
 * -------------------------
 * File: the auth feature's route list.
 *
 * A route says "when the URL is X, show component Y". This file holds the
 * routes for the sign-in area:
 *   /login     -> the Login component
 *   /register  -> the Register component
 *
 * These routes are LAZY: each component's code is downloaded only when someone
 * first visits that URL, instead of being included in the first download.
 *
 * This file only defines the list. It has no effect until app.routes.ts mounts
 * it, for example with `loadChildren: () => import('./features/auth/auth.routes')
 * .then((m) => m.authRoutes)`. The URL people see depends on the `path` given
 * there (a prefix such as /auth would give /auth/login).
 */

// `Routes` is the TypeScript type for a list of routes. It checks the shape of
// each entry as you write it.
import { Routes } from '@angular/router';

import { guestGuard } from '../../core/guards/auth-guard';

export const authRoutes: Routes = [
  {
    // The URL segment that selects this route.
    path: 'login',
    canActivate: [guestGuard],
    title: 'Login',
    // Angular loads this component when the user visits /login.
    // loadComponent takes a function that returns the component (lazily):
    //  - import('...') downloads that file on demand and returns a Promise
    //    (a value that arrives later).
    //  - .then((m) => m.Login) picks the component class out of the downloaded
    //    file. `m` is the file's exports, so the class must be named exactly Login.
    loadComponent: () => import('./views/login/login').then((m) => m.Login),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    title: 'Register',
    // Load the form when the visitor opens /register.
    loadComponent: () => import('./views/register/register').then((m) => m.Register),
  },
];

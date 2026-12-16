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

// A shared helper for routes that aren't built yet. It is a function that
// loads the placeholder view when called.
//  - import('...') downloads that file on demand and returns a Promise
//    (a value that arrives later).
//  - .then((m) => m.RouteUnavailable) picks the component class out of the
//    downloaded file. `m` is the file's exports.
const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

// `export` lets app.routes.ts import this list.
export const authRoutes: Routes = [
  {
    // The URL segment that selects this route.
    path: 'login',
    // The browser tab title while this route is showing.
    title: 'Login',
    // Angular loads this component when the user visits /login.
    // loadComponent takes a function that returns the component (lazily):
    //  - import('...') downloads that file on demand and returns a Promise
    //    (a value that arrives later).
    //  - .then((m) => m.Login) picks the component class out of the downloaded
    //    file. `m` is the file's exports, so the class must be named exactly Login.
    loadComponent: () => import('./views/login/login').then((m) => m.Login),
  },
  // Registration isn't built yet, so it shows the shared "unavailable" view.
  // `loadComponent: unavailable` passes the helper function itself (no brackets),
  // so Angular calls it only when /register is visited.
  {
    path: 'register',
    title: 'Register',
    // Load the form when the visitor opens /register.
    loadComponent: () => import('./views/register/register').then((m) => m.Register),
  },
];

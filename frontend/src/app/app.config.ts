/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/app.config.ts
 *
*
- This is the app's central settings list. Angular reads it once at startup
- (from main.ts) and sets up everything named in `providers`.
 *
- The important line is provideHttpClient(withInterceptors([...])).
- It turns on HttpClient and plugs our interceptors into it, so EVERY HTTP
- request made with HttpClient passes through them. Without this line, the
- interceptor files exist but never run.
 *
- Order matters: [errorInterceptor, csrfInterceptor]
-   - On the way OUT:  errorInterceptor runs first (passing the request on),
-                      then csrfInterceptor attaches the X-CSRF-TOKEN header
-                      for state-changing requests (POST, PUT, DELETE).
-   - On the way BACK: csrfInterceptor sees the response first, then
-                      errorInterceptor catches any HTTP errors (including if
-                      fetching the CSRF token failed) and converts them into
-                      a clean ApiError.
 */

// ApplicationConfig is the type for the settings object below.
// provideBrowserGlobalErrorListeners makes Angular report uncaught errors
// from the browser (it is part of the CLI's default setup).
import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
// Sets up routing. Angular is a single-page app: the browser loads index.html
// once, and the router swaps which component (view) is drawn inside
// <router-outlet /> as the URL changes, without reloading the page.
import { provideRouter, withInMemoryScrolling } from '@angular/router';
// The list that maps each URL path to the component (view) to show for it,
// defined in app.routes.ts.
import { routes } from './app.routes';
// Our error interceptor
import { errorInterceptor } from './core/interceptors/error.interceptor';
// provideHttpClient turns on Angular's HttpClient (used to call the backend).
// withInterceptors lets us attach interceptor functions to it.
import { provideHttpClient, withInterceptors } from '@angular/common/http';
// Our CSRF interceptor: fetches and attaches the X-CSRF-TOKEN header to
// state-changing requests (POST, PUT, DELETE) sent to the backend.
import { csrfInterceptor } from './core/interceptors/csrf.interceptor';

// `export` lets main.ts import this object.
export const appConfig: ApplicationConfig = {
    // `providers` is the list of features and services Angular sets up at startup.
  providers: [
    // Reports uncaught browser errors to Angular.
    provideBrowserGlobalErrorListeners(),
    // Turns on routing: decides which component to show in the router outlet
    // for each URL, using the routes list. withInMemoryScrolling makes in-page
    // links such as /style-guide#buttons scroll to their section.
    provideRouter(
      routes,
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
    ),
// Turns on HttpClient and runs our interceptors on every request.
    // Interceptors run in the order listed on the way out, and in reverse
    // order on the way back—so errorInterceptor sits on the outside and
    // catches failures from both the backend and csrfInterceptor.
    provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
  ]
};

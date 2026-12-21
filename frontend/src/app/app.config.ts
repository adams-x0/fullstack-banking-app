import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { customerIdentityInterceptor } from './core/interceptors/customer-identity.interceptor';
import { csrfInterceptor } from './core/interceptors/csrf.interceptor';

/**
 * Application-wide providers, passed to `bootstrapApplication` in `main.ts`.
 *
 * API calls use relative `/api/...` URLs. In development the Angular dev server
 * forwards them to Spring Boot (`proxy.conf.json`, enabled by `proxyConfig` in
 * `angular.json`). The browser therefore sees a single origin, so the session
 * cookie works without any CORS configuration.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // In-memory scrolling lets links such as /style-guide#buttons jump to their
    // section and restores the scroll position when the user goes back.
    provideRouter(
      routes,
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
    ),
    // Interceptors only run if they are registered here. Order matters: they
    // run in the listed order on the way out and in reverse on the way back.
    //   Out:  errorInterceptor -> customerIdentityInterceptor -> csrfInterceptor -> network
    //   Back: network -> csrfInterceptor -> customerIdentityInterceptor -> errorInterceptor
    // errorInterceptor sits on the outside so it also catches a failure to
    // fetch the CSRF token, not just failures from the backend itself.
    provideHttpClient(withInterceptors([errorInterceptor, customerIdentityInterceptor, csrfInterceptor])),
  ],
};

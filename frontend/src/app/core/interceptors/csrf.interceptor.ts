import { inject } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { switchMap } from 'rxjs';
import { CsrfTokenService } from '../services/csrf-token.service';

/** Methods that change data and therefore need the token. Reads (GET) are not protected. */
const writeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Adds Spring Security's CSRF token header to state-changing API requests, so
 * no service has to remember to do it.
 *
 * Requests are sent unchanged when they are not for `/api/`, are not a write
 * method, or target the registration endpoint (the one URL Spring exempts from
 * CSRF; keep it in agreement with `AuthService.register`).
 *
 * Nothing is retried. If the token is wrong the server answers 403 and
 * `errorInterceptor` reports it, which is the safe behavior for financial
 * requests.
 *
 * Registered after `errorInterceptor` in `app.config.ts`, so a failure while
 * fetching the token also passes through it and becomes a safe `ApiError`.
 */
export const csrfInterceptor: HttpInterceptorFn = (request, next) => {
    // Ignore the query string when matching, so /api/x?y=1 is treated as /api/x.
    const path = request.url.split('?')[0];

    if (
        !path.startsWith('/api/') ||
        !writeMethods.has(request.method) ||
        path === '/api/auth/register'
    ) {
        return next(request);
    }

    // Must be called here, while Angular is running the interceptor, because
    // inject() is only allowed in that context.
    const csrf = inject(CsrfTokenService);

    return csrf.getToken().pipe(
        // The server chooses the header name, so use it as the key. Requests
        // are immutable, hence clone.
        switchMap(({ headerName, token }) =>
            next(request.clone({ setHeaders: { [headerName]: token } })),
        ),
    );
};

/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/interceptors/csrf.interceptor.ts
 *
 * Spring Security rejects state-changing requests (POST, PUT, PATCH, DELETE)
 * that don't carry its CSRF token in a header. This interceptor adds that
 * header automatically, so no service has to remember to do it.
 *
 * For each outgoing request it decides:
 *   - Not an /api/ URL, not a write method, or the registration endpoint?
 *       -> send it unchanged.
 *   - Otherwise -> ask CsrfTokenService for the token, add it as a header
 *       (X-CSRF-TOKEN, or whatever name the server says), then send the request.
 *
 * It does not retry anything. If the token is wrong the server answers 403 and
 * errorInterceptor reports it, which is the safe behaviour for financial requests.
 *
 * Registration order matters in app.config.ts:
 *   withInterceptors([errorInterceptor, csrfInterceptor])
 * With errorInterceptor first, a failure while fetching the token also passes
 * through it and becomes a safe ApiError message.
 */

// inject: asks Angular for a service.
import { inject } from '@angular/core';
// HttpInterceptorFn: the type of an interceptor function.
import { HttpInterceptorFn } from '@angular/common/http';
// switchMap: waits for a value from one stream, then continues with a NEW
// stream built from that value. Here: wait for the token, then send the request.
import { switchMap } from 'rxjs';
// The service that fetches and remembers the token.
import { CsrfTokenService } from '../services/csrf-token.service';

// The HTTP methods that change data, and so need the token. GET is not listed
// because reading data is not protected. A Set stores unique values and
// answers "is this in the list?" quickly with .has(...).
const writeMethods = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Angular calls this for every request. `request` is the outgoing request and
// `next` sends it onward.
export const csrfInterceptor: HttpInterceptorFn = (request, next) => {
    // Take only the part of the URL before any "?", so /api/x?y=1 becomes /api/x.
    // `[0]` picks the first piece of the split.
    const path = request.url.split('?')[0];

    // Only attach the token to this app's relative API URLs.
    // Spring Security explicitly exempts registration from CSRF validation
    // `||` means "or": if ANY of these is true, skip the token and send the
    // request as it is.
    if (
        // Not one of our backend URLs.
        !path.startsWith('/api/') ||
        // Not a data-changing method (for example a GET).
        !writeMethods.has(request.method) ||
        // The one endpoint that Spring doesn't protect with CSRF.
        path === '/api/auth/register'
    ) {
        return next(request);
    }

    // Get the shared token service. This runs while Angular is calling the
    // interceptor, which is when inject(...) is allowed.
    const csrf = inject(CsrfTokenService);

    // getToken() gives a stream with the token. `.pipe(...)` attaches steps.
    return csrf.getToken().pipe(
        // When the token arrives, build the real request and send it.
        // `({ headerName, token })` pulls those two fields out of the token object.
        switchMap(({ headerName, token }) =>
            // Requests can't be modified, so .clone makes a copy with a change.
            // `[headerName]: token` uses the server's header name as the key,
            // e.g. { 'X-CSRF-TOKEN': 'abc123' }.
            next(request.clone({ setHeaders: { [headerName]: token } })),
        ),
    );
};
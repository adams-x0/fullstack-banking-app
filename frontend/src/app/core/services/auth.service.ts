/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/services/auth.service.ts
 *
 * The one place that talks to the backend's sign-in endpoints:
 *   - login()          POST /api/auth/login     sign in
 *   - getCurrentUser() GET  /api/auth/me        "who is signed in right now?"
 *   - logout()         POST /api/auth/logout    sign out
 *   - register()       POST /api/auth/register  create an account
 *
 * It also keeps the CSRF token in step with the session. Spring Security
 * replaces the session when you log in and ends it when you log out, which
 * makes any saved CSRF token useless. So this service calls csrf.clear() at
 * those moments, so the next write request fetches a fresh token.
 *
 * Three requests set HANDLE_ERROR_INLINE (login, getCurrentUser and register).
 * That tells errorInterceptor NOT to show the shared banner for them, because
 * the caller deals with their errors itself. IMPORTANT: it suppresses the banner
 * for EVERY error from that request, not just the expected one, so whoever calls
 * these methods must show or handle failures (for example with FormError).
 *
 * register() sends no CSRF token: csrfInterceptor skips that exact URL because
 * Spring Security does not check CSRF on it. Keep the two in agreement.
 */

// HttpClient : makes requests. HttpContext: attaches extra info to one request.
import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
// RxJS tools (an Observable is a stream of values over time; nothing runs
// until someone subscribes):
//  - catchError: runs code if the stream fails, and can replace the failure.
//  - map       : changes each value into another value.
//  - of        : makes a stream that instantly gives a value you already have.
//  - switchMap : waits for a value, then continues with a NEW stream built from it.
//  - tap       : runs code on a value or an error without changing it.
import { catchError, map, of, switchMap, tap } from 'rxjs';
// The flag that tells the error interceptor to skip the shared banner.
import { HANDLE_ERROR_INLINE } from '../interceptors/error.interceptor';
// The error class the interceptor throws, used to recognise its errors.
import { ApiError } from '../models/api-error.model';
// The service that fetches and remembers the CSRF token.
import { CsrfTokenService } from './csrf-token.service';

// Spring returns this shape from both the login and current-user endpoints.
// An interface exists only while you build the code; it checks your typing
// but does not check the real response.
export interface AuthUser {
    userId: number;
    username: string;
    role: string;
}

// What the registration form sends. The field names must match what Spring expects.
// They are also the field names the backend uses in `fieldErrors`, so a form can
// show each problem next to the right input.
export interface RegisterRequest {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
  email: string;
}

// One shared copy for the whole app.
@Injectable({ providedIn: 'root' })
export class AuthService {
    // The services this one needs, supplied by Angular.
    private readonly http = inject(HttpClient);
    private readonly csrf = inject(CsrfTokenService);

    // Signs the user in. Returns a stream that gives the signed-in user, or
    // fails with an ApiError (for example INVALID_CREDENTIALS).
    login(username: string, password: string) {
        // The sign-in form handles errors such as incorrect credentials inline.
        // This "sticky note" on the request tells errorInterceptor to skip the banner.
        const context = new HttpContext().set(HANDLE_ERROR_INLINE, true);

        // The interceptor obtains the pre-login token and attaches it to this POST.
        // (That is csrfInterceptor. This service doesn't touch the header.)
        return this.http
            .post<AuthUser>('/api/auth/login', { username, password }, { context })
            .pipe(
                // Runs only if the login succeeded; `user` is the response body.
                switchMap((user) => {
                    // Spring changes the session ID and clears the old CSRF token after
                    // login succeeds. Discard our copy before asking for the new token.
                    this.csrf.clear();

                    // Fetch the new token now so the next write request is ready.
                    return this.csrf.getToken().pipe(
                        // getToken() caches the fresh token. Return the user to the caller.
                        map(() => user),

                        // This catches only a token refresh failure. The login already
                        // succeeded, so return the user and let the next write fetch a token.
                        catchError(() => of(user)),
                    )
                })
            )
    }

    // Asks the backend who is signed in. Useful when the app starts, to restore
    // the signed-in state after a page reload.
    getCurrentUser() {
        // A session check may return 401 when a visitor hasn't signed in yet.
        // That is normal, so skip the banner for it.
        const context = new HttpContext().set(HANDLE_ERROR_INLINE, true);

        return this.http.get<AuthUser>('/api/auth/me', { context }).pipe(
            // `tap` with an `error` handler looks at a failure without hiding it:
            // the caller still receives the same error afterwards.
            tap({
                error: (error: unknown) => {
                    // The error interceptor gives us the backend's authentication code.
                    // A missing or expired session makes its cached token stale.
                    // `instanceof ApiError` confirms the error is one of ours before
                    // we read its `code`.
                    if (error instanceof ApiError && error.code === 'AUTHENTICATION_REQUIRED') {
                        this.csrf.clear();
                    }
                },
            }),
        );
    }

    // Signs the user out. The POST needs a CSRF token, which csrfInterceptor adds.
    logout() {
      // Logout uses the current token. Clear the cache after Spring ends the session.
      // `null` is the request body: there is nothing to send.
      return this.http.post<void>('/api/auth/logout', null).pipe(
        // Runs only if logout succeeded.
        tap(() => this.csrf.clear()),
      );
    }

  // Creates a new account. Returns a stream that completes when the server
  // accepts the registration, or fails with an ApiError.
  register(request: RegisterRequest) {
    // The registration page displays its own validation and API errors.
    const context = new HttpContext().set(HANDLE_ERROR_INLINE, true);

    // A relative URL goes through the Angular development proxy.
    // Spring Security and the existing CSRF interceptor exempt registration.
    // `unknown` because this code doesn't read the response body. Change it to
    // a real type if the page needs data from the response.
    return this.http.post<unknown>('/api/auth/register', request, { context });
  }
}

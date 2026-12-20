import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, of, switchMap, tap } from 'rxjs';
import { HANDLE_ERROR_INLINE } from '../interceptors/error.interceptor';
import { CsrfTokenService } from './csrf-token.service';

/** User returned by both the login and current-user endpoints. */
export interface AuthUser {
  userId: number;
  username: string;
  role: string;
}

/**
 * Body of the registration request. Field names must match what Spring expects.
 * They are also the names the backend uses in `fieldErrors`, so a form can show
 * each problem next to the right input.
 */
export interface RegisterRequest {
  username: string;
  password: string;
  firstName: string;
  lastName: string;
  email: string;
}

export interface RegisterResponse extends AuthUser {
  firstName: string;
  lastName: string;
  email: string;
  createdAt: string;
}

/**
 * The one place that calls the backend's authentication endpoints.
 *
 * It also keeps the CSRF token in step with the session. Spring Security
 * replaces the session on login and ends it on logout, which makes a saved CSRF
 * token useless, so this service clears the cached token at those moments and
 * the next write request fetches a fresh one.
 *
 * Every request here sets `HANDLE_ERROR_INLINE`, so `errorInterceptor` does not
 * show the shared banner for them. That suppresses the banner for every error
 * from these calls, not just the expected one, so callers must display or
 * handle each failure themselves.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly csrf = inject(CsrfTokenService);

  /**
   * Signs the user in and prepares CSRF protection for later writes.
   *
   * @returns A stream that emits the signed-in user, or fails with an
   *          `ApiError` (for example `INVALID_CREDENTIALS`).
   */
  login(username: string, password: string) {
    const context = new HttpContext().set(HANDLE_ERROR_INLINE, true);

    // csrfInterceptor attaches the pre-login token to this POST, so this
    // service never touches the header.
    return this.http
      .post<AuthUser>('/api/auth/login', { username, password }, { context })
      .pipe(
        switchMap((user) => {
          // Spring changes the session ID and invalidates the old CSRF
          // token after login. Discard our copy before asking for the new one.
          this.csrf.clear();

          // Fetch the new token now so the next write request is ready.
          return this.csrf.getToken().pipe(
            map(() => user),

            // Only a failed token refresh is caught here. The login
            // itself succeeded, so return the user and let the next
            // write request fetch a token.
            catchError(() => of(user)),
          )
        })
      )
  }

  /**
   * Asks the backend who is signed in. Used to restore the signed-in state
   * after a page reload, because the Angular user signal starts empty.
   * A 401 here only means "nobody is signed in", so it is not shown as an error.
   */
  getCurrentUser() {
    const context = new HttpContext().set(HANDLE_ERROR_INLINE, true);

    return this.http.get<AuthUser>('/api/auth/me', { context });
  }

  /**
   * Ends the session on the server, then discards the cached CSRF token.
   * The POST needs a token, which `csrfInterceptor` adds. The local user is
   * cleared separately by `SessionService.logout()`, not here.
   */
  logout() {
    return this.http.post<void>('/api/auth/logout', null, {
      context: new HttpContext().set(HANDLE_ERROR_INLINE, true),
    }).pipe(
      // The old token belongs to the session that just ended.
      tap(() => this.csrf.clear()),
    );
  }

  /**
   * Creates a new account. It does not sign the user in.
   *
   * No CSRF token is sent: Spring Security and `csrfInterceptor` both exempt
   * this exact URL, so the two must be kept in agreement.
   *
   * @returns A stream that emits the created account when the server accepts
   *          the registration, or fails with an `ApiError` whose `fieldErrors`
   *          name the invalid fields.
   */
  register(request: RegisterRequest) {
    // The registration page displays its own validation and API errors.
    const context = new HttpContext().set(HANDLE_ERROR_INLINE, true);

    return this.http.post<RegisterResponse>('/api/auth/register', request, { context });
  }
}
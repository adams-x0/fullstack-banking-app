import { inject } from '@angular/core';
import {
    HttpContextToken,
    HttpErrorResponse,
    HttpInterceptorFn,
} from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { ApiError, isBackendApiError } from '../models/api-error.model';
import { NotificationService } from '../services/notification.service';
import { SessionService } from '../services/session.service';

/**
 * Per-request opt-out from the shared banner. Set it to `true` in the request's
 * `HttpContext` when the caller shows the failure itself (the login and
 * registration forms do). It only suppresses the banner: the request still
 * fails with an `ApiError`, so the caller must handle every error it can get.
 * The flag stays in Angular and is never sent to Spring Boot.
 */
export const HANDLE_ERROR_INLINE = new HttpContextToken<boolean>(() => false);

/** Message for each backend error code. These codes come from Spring Boot. */
const businessMessages: ReadonlyMap<string, string> = new Map([
    ['INVALID_CREDENTIALS', 'The username or password is incorrect.'],
    ['AUTHENTICATION_REQUIRED', 'Please sign in to continue.'],
    ['USERNAME_TAKEN', 'That username is already taken.'],
    ['SESSION_CHANGED', 'Your session has changed. Please refresh before continuing.'],
    ['INVITATION_CONFLICT', 'This invitation has changed. Refresh and check its status.'],
    ['PASSWORD_COMPROMISED', 'Choose a different password. This one has appeared in a data breach.'],
    ['PASSWORD_CHECK_UNAVAILABLE', 'Password verification is temporarily unavailable.'],
    ['AUTHENTICATION_UNAVAILABLE', 'Sign-in is temporarily unavailable.'],
]);

/**
 * Fallback message for each HTTP status, used when there is no matching
 * backend code. Status 0 means the browser got no response at all (offline,
 * or the server is unreachable).
 */
const statusMessages: ReadonlyMap<number, string> = new Map([
    [0, 'Could not reach the server. Check your connection.'],
    [400, 'Please check your input and try again.'],
    [401, 'Please sign in to continue.'],
    [403, 'This request was denied. Check your access or refresh the page.'],
    [404, 'The requested resource is unavailable.'],
    [409, 'This request conflicts with the current state. Refresh and check your changes.'],
    [503, 'The service is temporarily unavailable.'],
]);

/** Message for each form field the backend can report. Unlisted fields get a generic one. */
const fieldMessages: ReadonlyMap<string, string> = new Map([
    ['username', 'Enter a username of up to 50 characters.'],
    ['password', 'Check that your password meets the requirements.'],
    ['firstName', 'Enter a first name of up to 100 characters.'],
    ['lastName', 'Enter a last name of up to 100 characters.'],
    ['email', 'Enter a valid email address.'],
]);

/**
 * Converts failed `/api/` requests into an `ApiError` with frontend-written text.
 *
 * Why convert: the server's raw message can contain technical detail, and a
 * proxy or network failure may not return our JSON at all. Mapping the error
 * code or status to our own wording means users always see a safe, readable
 * message, and components get one predictable error type.
 *
 * Who displays the error: this interceptor publishes it to the shared banner
 * through `NotificationService` unless the request set `HANDLE_ERROR_INLINE`,
 * in which case the calling feature shows it. Either way the `ApiError` is
 * re-thrown so the caller can still react to it.
 *
 * Message priority, first match wins:
 * backend error code, then HTTP status, then a generic 5xx text, then a generic text.
 *
 * Expired sessions: a 401 on a request that started while a user was signed in
 * means the session ended. Instead of the generic banner, this calls
 * `SessionService.handleSessionExpiration()`, which signs the user out locally
 * and redirects to `/login`.
 *
 * Requests are never retried. A repeated financial request could move money
 * twice, so the user must check the result and decide.
 */
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
    // Only the app's own backend. Other URLs pass through untouched.
    if (!request.url.startsWith('/api/')) return next(request);

    // inject() only works while Angular is setting this function up, so the
    // services are resolved here and not inside the catchError callback.
    const notifications = inject(NotificationService);

    const session = inject(SessionService);
    // Who was signed in when the request started. Used below to ignore late
    // failures that no longer belong to the current user.
    const startedAs = session.user();
    const path = request.url.split(/[?#]/)[0];

    return next(request).pipe(
        // Successful responses pass through untouched.
        catchError((failure: unknown) => {

            // Not an HTTP failure (for example a bug in our own code): pass it
            // on unchanged instead of pretending it is an API error.
            if (!(failure instanceof HttpErrorResponse)) {
                return throwError(() => failure);
            }

            // The proxy or server can answer with plain text or HTML. Trust the
            // body only if it has the shape of our backend error.
            const body = isBackendApiError(failure.error) ? failure.error : undefined;
            const code = body?.code ?? 'UNKNOWN_ERROR';

            // Keep the backend's field names so a form can find the matching
            // control, but replace the server text with our own copy.
            const fieldErrors = Object.fromEntries(
                Object.keys(body?.fieldErrors ?? {}).map((field) => [
                    field,
                    fieldMessages.get(field) ?? 'Check this field.',
                ]),
            );

            const message =
                businessMessages.get(code) ??
                statusMessages.get(failure.status) ??
                (failure.status >= 500
                    ? 'The server could not complete the request. For a financial operation, check its status before submitting again.'
                    : 'Something went wrong while completing your request.'
                );

            const error = new ApiError(failure.status, code, message, fieldErrors);

            // A 401 for a signed-in user means the session ended on the server.
            // Sign-in, registration and sign-out are excluded because their own
            // 401s are ordinary failures.
            //
            // Comparing `startedAs` with the current user (by reference) means a
            // slow, late failure cannot sign out, or show a banner to, someone
            // who has since logged in again.
            const expired = failure.status === 401 && startedAs && code !== 'INVALID_CREDENTIALS'
                && !['/api/auth/login', '/api/auth/register', '/api/auth/logout'].includes(path);
            const sessionConflict = failure.status === 409 && code === 'SESSION_CHANGED';
            const customerDenied = failure.status === 403 && code === 'ACCESS_DENIED';
            if ((sessionConflict || customerDenied) && startedAs?.role === 'CUSTOMER' &&
                /^\/api\/accounts(?:\/|$)/.test(path)) {
                if (startedAs === session.user()) session.reconcileCustomerSession(path, request.method === 'POST');
            } else if (expired) {
                if (startedAs === session.user()) session.handleSessionExpiration();
            } else if (!request.context.get(HANDLE_ERROR_INLINE) && startedAs === session.user()) {
                notifications.showError(error.message);
            }

            return throwError(() => error);

        }),
    );
};

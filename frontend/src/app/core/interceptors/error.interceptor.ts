/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/interceptors/error.interceptor.ts
 *
 * An interceptor is a function that sits between your app and the network.
 * Every HTTP request passes through it on the way out, and every response (or
 * failure) passes through it on the way back. This one watches for FAILED
 * requests to the backend (URLs starting with /api/) and does four things:
 *
 *   1. Works out what went wrong: a backend error code if the body is valid,
 *      otherwise 'UNKNOWN_ERROR', plus the HTTP status.
 *   2. Picks a friendly message written by the frontend. Raw server text is
 *      never shown to users.
 *   3. Shows that message in the shared banner (NotificationService), unless
 *      the request asked to handle its own error inline.
 *   4. Re-throws a clean ApiError so the code that made the request can still
 *      react to it (for example a form showing errors next to its fields).
 *
 * Message priority (first match wins):
 *   backend error code  ->  HTTP status  ->  generic 5xx text  ->  generic text
 *
 * It never retries a request. A repeated financial request could move money
 * twice, so the user must check the result and decide.
 */

// `inject` lets a plain function ask Angular for a service.
import { inject } from '@angular/core';
// Types and helpers from Angular's HTTP library:
//  - HttpContextToken : a label for attaching extra info to ONE request.
//  - HttpErrorResponse: the object Angular creates when a request fails.
//  - HttpInterceptorFn: the type of an interceptor function.
import {
    HttpContextToken,
    HttpErrorResponse,
    HttpInterceptorFn,
} from '@angular/common/http';
// RxJS is the library Angular uses for streams of values over time.
//  - catchError: runs your code only when the stream fails.
//  - throwError: creates a stream that fails with an error you provide.
import { catchError, throwError } from 'rxjs';
// Our own error type and the runtime check for the backend's JSON shape.
import { ApiError, isBackendApiError } from '../models/api-error.model';
// The shared "mailbox" that the error banner reads from.
import { NotificationService } from '../services/notification.service';
import { SessionService } from '../services/session.service';

// A form can handle an error inline and suppress the shared banner.
// This flag stays in Angular and is never sent to Spring Boot.
//
// A request can carry this flag like a sticky note. Defaults to false
// (`() => false`), which means "show the banner as usual". A form that wants
// to show its own error sets it to true on its request.
export const HANDLE_ERROR_INLINE = new HttpContextToken<boolean>(() => false);

// Lookup table 1: backend error code -> friendly message.
// A Map stores pairs of (key, value). `ReadonlyMap` means nobody can add or
// change entries after creation. Each inner [ 'KEY', 'text' ] is one pair.
// These codes come from the Spring Boot backend.
const businessMessages: ReadonlyMap<string, string> = new Map([
    ['INVALID_CREDENTIALS', 'The username or password is incorrect.'],
    ['AUTHENTICATION_REQUIRED', 'Please sign in to continue.'],
    ['USERNAME_TAKEN', 'That username is already taken.'],
    ['INVITATION_CONFLICT', 'This invitation has changed. Refresh and check its status.'],
    ['PASSWORD_COMPROMISED', 'Choose a different password. This one has appeared in a data breach.'],
    ['PASSWORD_CHECK_UNAVAILABLE', 'Password verification is temporarily unavailable.'],
    ['AUTHENTICATION_UNAVAILABLE', 'Sign-in is temporarily unavailable.'],
]);

// Lookup table 2: HTTP status number -> friendly message.
// Used when there is no matching backend code. Status 0 is special: it means
// the browser got no response at all (offline, or the server is unreachable).
const statusMessages: ReadonlyMap<number, string> = new Map([
    [0, 'Could not reach the server. Check your connection.'],
    [400, 'Please check your input and try again.'],
    [401, 'Please sign in to continue.'],
    [403, 'This request was denied. Check your access or refresh the page.'],
    [404, 'The requested resource is unavailable.'],
    [409, 'This request conflicts with the current state. Refresh and check your changes.'],
    [503, 'The service is temporarily unavailable.'],
]);

// Lookup table 3: form field name -> friendly message for that field.
// Fields that are not listed here get a generic message further down.
const fieldMessages: ReadonlyMap<string, string> = new Map([
    ['username', 'Enter a username of up to 50 characters.'],
    ['password', 'Check that your password meets the requirements.'],
    ['firstName', 'Enter a first name of up to 100 characters.'],
    ['lastName', 'Enter a last name of up to 100 characters.'],
    ['email', 'Enter a valid email address.'],
]);

// The interceptor itself. Angular calls it for every HTTP request.
// `request` is the outgoing request. `next` sends it onward (to the next
// interceptor or to the network). The arrow function `(request, next) => {...}`
// is how a function is written without a name.
export const errorInterceptor: HttpInterceptorFn = (request, next) => {
    // Limit this interceptor to the app's relative backend URLs.
    // For anything else (other sites, files), send the request on untouched
    // and leave without adding any error handling.
    if (!request.url.startsWith('/api/')) return next(request);

    // Resolve the service while Angular's injection context is active.
    // `inject(...)` only works while Angular is setting this function up, so it
    // is called here at the top and not later inside a callback.
    const notifications = inject(NotificationService);

    const sessionServ = inject(SessionService); //TODO: sessionService needs authService which uses Error interceptor for one function, resulting in runtime error
    //const sessionServFunc = inject(SessionService).handleSessionExpiration;

    // `next(request)` sends the request and returns a stream of the result.
    // `.pipe(...)` attaches steps to that stream.
    return next(request).pipe(
        // catchError runs ONLY if the request fails. Successful responses pass
        // through untouched. `failure` is whatever went wrong; `unknown` means
        // we must check what it is before using it.
// unknown is a TypeScript type annotation, not a value assignment. It doesn't change what failure holds at runtime.

// It tells TypeScript: "We don't know what kind of error was thrown yet, so don't let me access properties on it until I check what it is."
        catchError((failure: unknown) => {

            // If this isn't an HTTP failure (for example a bug in our own code),
            // pass it along unchanged instead of pretending it is an API error.
            if (!(failure instanceof HttpErrorResponse)) {
                return throwError(() => failure);
            }

            // The proxy or server can return plain text or HTML instead of JSON.
            // `failure.error` is the response body. Use it only if it passes our
            // shape check; otherwise `body` is undefined.
            const body = isBackendApiError(failure.error) ? failure.error : undefined;
            // `body?.code` reads `code` safely: if body is undefined it gives
            // undefined instead of crashing. `??` supplies a fallback when the
            // left side is undefined or null.
            const code = body?.code ?? 'UNKNOWN_ERROR';

            // Keep field names so a form can find the matching control.
            // Use frontend copy for display instead of rendering raw server text.
            //
            // Step by step:
            //  - Object.keys(...) lists the field names, e.g. ['username'].
            //    (`?? {}` uses an empty object if there are no field errors.)
            //  - .map(...) turns each name into a pair: [name, friendly text].
            //  - Object.fromEntries(...) builds an object from those pairs,
            //    e.g. { username: 'Enter a username of up to 50 characters.' }.
            // The server's own field text is dropped on purpose.
            const fieldErrors = Object.fromEntries(
                Object.keys(body?.fieldErrors ?? {}).map((field) => [
                    field,
                    fieldMessages.get(field) ?? 'Check this field.',
                ]),
            );

            // Choose the message to show. `??` tries each option in order and
            // takes the first one that is not undefined:
            //   1. a message for the backend error code
            //   2. a message for the HTTP status
            //   3. for any server error (500 and up), a general warning about
            //      financial operations; otherwise a generic message
            // `.get(...)` returns undefined when the key isn't in the table.
            const message =
                businessMessages.get(code) ??
                statusMessages.get(failure.status) ??
                (failure.status >= 500
                    ? 'The server could not complete the request. For a financial operation, check its status before submitting again.'
                    : 'Something went wrong while completing your request.'
                );

            // Build the clean error that the rest of the app will receive.
            const error = new ApiError(failure.status, code, message, fieldErrors);

            // Show the banner unless this request asked to handle its own error.
            // `!` means "not": this runs when the inline flag is false.
            if (!request.context.get(HANDLE_ERROR_INLINE)) {
                notifications.showError(error.message);
            }

            //alex: if session expired, kill session
            if (failure.status == 401) {
                //console.log("my error reached"); //debug
                //inject(SessionService).handleSessionExpiration();
                sessionServ.handleSessionExpiration();
                //sessionServFunc();
            }

            // The calling feature still receives the error and can react to its code.
            // There is no retry here, including for financial requests.
            // `throwError(() => error)` makes the stream fail with our ApiError,
            // so the caller's own error handling still runs.
            return throwError(() => error);

        }),
    );
};
/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/models/api-error.model.ts
 *
 * When an API request fails, two things can be true:
 *   1. The Spring Boot backend sent back a JSON error body.
 *   2. Something else answered instead (the dev proxy, a network failure,
 *      an HTML error page), so the body is NOT in the shape we expect.
 *
 * This file defines everything the error interceptor needs to handle both:
 *
 *   - BackendApiError  : the JSON shape Spring Boot sends (a description only).
 *   - isBackendApiError: a runtime check that proves a response body really
 *                        has that shape before we trust it.
 *   - ApiError         : the safe, predictable error the interceptor hands to
 *                        components and services. Its text is written by the
 *                        frontend, never copied blindly from the server.
 *
 * Flow:  failed request -> interceptor -> isBackendApiError(body)?
 *        -> build an ApiError -> components show message / fieldErrors.
 */

// ---------------------------------------------------------------------------
// 1. The shape of the error JSON that Spring Boot sends.
// ---------------------------------------------------------------------------

// This matches Spring Boot's ApiErrorDTO.
// An interface only exists while TypeScript compiles your code. It is erased
// before the app runs, so it cannot check what the server really sent.
// That is why we treat response bodies as untrusted until we check their shape.
//
// `export` lets other files import this type.
export interface BackendApiError {

    // A machine-readable label for the problem, e.g. 'INVALID_CREDENTIALS'.
    // The frontend uses it to pick a friendly message.
    code: string;
    // The server's own description. We do NOT show this to users, because
    // it could contain technical details.
    message: string;
    // Field-level validation problems. The key is the form field name and the
    // value is the problem, e.g. { username: 'must not be blank' }.
    // Record<string, string> means "an object whose keys and values are strings".
    fieldErrors: Record<string, string>;
}

// ---------------------------------------------------------------------------
// 2. The error that the rest of the Angular app receives.
// ---------------------------------------------------------------------------

// This is what the interceptor gives Angular components and services.
// `message` and `fieldErrors` contain frontend-controlled display text.
//
// `extends Error` makes this a real JavaScript error, so it works with
// try/catch and RxJS error handling and carries a stack trace.
export class ApiError extends Error {

    // The constructor runs when you write `new ApiError(...)`.
    constructor(
        // Putting `public readonly` before a parameter does two jobs at once:
        // it creates a property with that name and assigns the value to it.
        // `readonly` means the value cannot be changed after creation.
        // The HTTP status number, e.g. 401, 403, 500. (0 means network failure.)
        public readonly status: number,
        // The backend's error code, or 'UNKNOWN_ERROR' if the body was unusable.
        public readonly code: string,
        // No `public` here: this goes to the parent Error class instead
        // (see super below), which stores it as `this.message`.
        message: string,
        // Field problems for forms, keyed by field name.
        // `= {}` is a default: if the caller passes nothing, this is an empty
        // object, so reading it never gives `undefined`.
        public readonly fieldErrors: Readonly<Record<string, string>> = {},
    ) {
        // In a class that extends another, `super(...)` must run first.
        // It calls the parent Error constructor and sets the error message.
        super(message);
        // The name shown in logs and stack traces: "ApiError: ..." instead of "Error: ...".
        this.name = 'ApiError';
    }
}

// ---------------------------------------------------------------------------
// 3. A runtime check that a response body really is a BackendApiError.
// ---------------------------------------------------------------------------

// This is a "type guard". The return type `value is BackendApiError` tells
// TypeScript: when this function returns true, treat `value` as a
// BackendApiError from then on.
//
// `unknown` means "could be anything", which is the honest type for a
// response body we have not checked yet.
export function isBackendApiError(value: unknown): value is BackendApiError {

    // A valid body must be an object. typeof null is also 'object' in
    // JavaScript (a historical quirk), so null is rejected separately.
    // Strings, numbers and undefined are rejected here too.
    if (typeof value !== 'object' || value === null) return false;

    // Now that we know it is an object, view it as a "maybe-complete"
    // BackendApiError. Partial<...> makes every property optional, so
    // TypeScript lets us test each one without assuming it exists.
    const body = value as Partial<BackendApiError>;

    // Every line below must be true for the body to count as valid.
    // `&&` means "and"; evaluation stops at the first false.
    return (
        // `code` must be text.
        typeof body.code === 'string' &&
        // `message` must be text.
        typeof body.message === 'string' &&
        // `fieldErrors` must be an object (it must be present, even if empty)...
        typeof body.fieldErrors === 'object' &&
        // ...and not null (typeof null is 'object', as noted above)...
        body.fieldErrors !== null &&
        // ...and not an array (arrays are also typeof 'object').
        !Array.isArray(body.fieldErrors) &&
        // Every value inside fieldErrors must itself be text.
        // Object.values gives the values as a list; .every(...) is true only
        // if the test passes for all of them.
        Object.values(body.fieldErrors).every((message) => typeof message === 'string')
    )
}
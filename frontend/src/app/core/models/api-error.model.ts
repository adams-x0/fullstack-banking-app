/**
 * Error body returned by Spring Boot (its `ApiErrorDTO`).
 *
 * This only describes the expected shape. TypeScript types are erased at
 * runtime and cannot verify a real response, so check a body with
 * `isBackendApiError` before trusting it.
 */
export interface BackendApiError {
    /** Machine-readable label such as `INVALID_CREDENTIALS`, used to pick our own message. */
    code: string;
    /** The server's description. Never shown to users, because it may contain technical detail. */
    message: string;
    /** Field-level validation problems, keyed by form field name. */
    fieldErrors: Record<string, string>;
}

/**
 * The error that components and services receive for a failed API call.
 *
 * `message` and `fieldErrors` are written by the frontend (see
 * `errorInterceptor`), so they are safe to display. Use `status` and `code` for
 * logic, not for display. Extending `Error` keeps it compatible with
 * `try/catch` and RxJS error handling, and preserves the stack trace.
 */
export class ApiError extends Error {
    constructor(
        /** HTTP status, for example 401 or 500. `0` means the browser got no response. */
        public readonly status: number,
        /** The backend's error code, or `UNKNOWN_ERROR` if the body was unusable. */
        public readonly code: string,
        message: string,
        /** Display text per form field name, so a form can show it next to the input. */
        public readonly fieldErrors: Readonly<Record<string, string>> = {},
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

/**
 * Type guard: true only if `value` has the full `BackendApiError` shape.
 *
 * Needed because a failed request may return HTML, plain text or nothing, for
 * example when the dev proxy or a network failure answers instead of Spring Boot.
 */
export function isBackendApiError(value: unknown): value is BackendApiError {
    // typeof null is 'object', so null needs its own check.
    if (typeof value !== 'object' || value === null) return false;

    const body = value as Partial<BackendApiError>;

    return (
        typeof body.code === 'string' &&
        typeof body.message === 'string' &&
        // fieldErrors must be present and a plain object. Arrays and null also
        // report typeof 'object', so they are excluded explicitly.
        typeof body.fieldErrors === 'object' &&
        body.fieldErrors !== null &&
        !Array.isArray(body.fieldErrors) &&
        Object.values(body.fieldErrors).every((message) => typeof message === 'string')
    )
}
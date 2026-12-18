import { HttpBackend, HttpClient } from "@angular/common/http";
import { inject, Injectable } from '@angular/core';
import { finalize, Observable, of, shareReplay, tap } from "rxjs";

/** Response of `GET /api/auth/csrf`: the header to send and its value. */
interface CsrfToken {
    headerName: string;
    token: string;
}

/**
 * Fetches and remembers the CSRF token that Spring Security requires on
 * state-changing requests.
 *
 * The backend hands the token out at `GET /api/auth/csrf`, and the frontend
 * sends it back in a header on POST, PUT, PATCH and DELETE requests
 * (`csrfInterceptor` does this). Keeping the token here means:
 * - a saved copy is reused instead of fetching one per request, and
 * - callers that ask at the same moment share a single network request.
 */
@Injectable({ providedIn: 'root' })
export class CsrfTokenService {
    // `HttpBackend` sends requests without running any interceptors. This is
    // required: `csrfInterceptor` calls `getToken()` for every write request,
    // so a token request that went through it would trigger the interceptor
    // again and loop forever. A side effect is that `errorInterceptor` does not
    // see failures of this one request either.
    private readonly http = new HttpClient(inject(HttpBackend));

    private cachedToken?: CsrfToken;
    /** The token request in progress, so concurrent callers can share it. */
    private pendingRequest?: Observable<CsrfToken>;
    /**
     * Incremented by `clear()`. Each request remembers the value it started
     * with, so a response that arrives after the session changed can be told
     * apart from a current one.
     */
    private sessionVersion = 0;

    /**
     * Returns the token: the saved one if there is one, otherwise the result of
     * a request that is started, or joined if one is already running.
     *
     * The stream fails if the session changed while the request was running,
     * because that token belongs to the old session and must not be saved.
     */
    getToken(): Observable<CsrfToken> {
        if (this.cachedToken) return of(this.cachedToken);
        if (this.pendingRequest) return this.pendingRequest;
        const version = this.sessionVersion;

        this.pendingRequest = this.http.get<CsrfToken>('/api/auth/csrf').pipe(
            tap((token) => {
                // Throwing here turns the response into an error instead of
                // saving a token from before the login or logout.
                if (version != this.sessionVersion) {
                    throw new Error('The session changed while loading the security token');
                }
                this.cachedToken = token;
            }),
            finalize(() => {
                // An old request must not clear a newer session's pending request.
                if (version === this.sessionVersion) {
                    this.pendingRequest = undefined;
                }
            }),
            // Concurrent callers share one GET. `bufferSize: 1` replays the
            // latest value to late subscribers, and `refCount: true` cancels the
            // request if every subscriber leaves.
            shareReplay({ bufferSize: 1, refCount: true }),
        );

        return this.pendingRequest;
    }

    /**
     * Forgets the saved token and invalidates any request still in flight.
     * Call it whenever the session changes (after login, logout or expiry):
     * Spring Security replaces the session, so the old token stops working.
     */
    clear(): void {
        this.sessionVersion++;
        this.cachedToken = undefined;
        this.pendingRequest = undefined;
    }
}
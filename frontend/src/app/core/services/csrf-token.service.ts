/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/services/csrf-token.service.ts
 *
 * Spring Security protects state-changing requests (POST, PUT, DELETE) with a
 * CSRF token. The backend hands the token out at GET /api/auth/csrf, and the
 * frontend must send it back in the X-CSRF-TOKEN header on those requests.
 *
 * This service is the one place that fetches and remembers that token:
 *   - getToken() returns the token. It reuses a saved copy when it has one.
 *   - If several parts of the app ask at the same moment, they share ONE
 *     network request instead of each making their own.
 *   - clear() forgets the saved token. Call it whenever the session changes
 *     (after login and after logout), because the backend rotates the session
 *     and the old token stops working.
 *
 * A response that arrives AFTER clear() belongs to the old session. The
 * `sessionVersion` counter detects that and throws the stale token away.
 *
 * The token request skips the app's interceptors on purpose (see `http` below).
 */

// HttpBackend: the lowest-level HTTP sender. It sits BELOW all interceptors.
// HttpClient : the class used to make requests.
import { HttpBackend, HttpClient } from "@angular/common/http";
// inject     : asks Angular for a service.
// Injectable : marks a class as a service Angular can create and hand out.
import { inject, Injectable } from '@angular/core';
// RxJS tools. An Observable is a stream that delivers values over time, and
// nothing runs until someone subscribes to it.
//  - finalize   : runs code when the stream ends for ANY reason (done, failed,
//                 or everyone unsubscribed).
//  - Observable : the type of such a stream.
//  - of         : makes a stream that instantly gives one value you already have.
//  - shareReplay: lets many subscribers share one underlying request and
//                 replays the last value to anyone who subscribes later.
//  - tap        : runs code on each value without changing it.
import { finalize, Observable, of, shareReplay, tap } from "rxjs";

// The JSON shape of GET /api/auth/csrf. Not exported, so only this file uses it.
// headerName is the header to send (e.g. 'X-CSRF-TOKEN'); token is its value.
interface CsrfToken {
    headerName: string;
    token: string;
}

// One shared copy for the whole app, like NotificationService.
@Injectable({ providedIn: 'root' })
export class CsrfTokenService {
    // Use Angular's low-level HTTP backend for this one endpoint.
    // It skips the interceptors and still uses the browser's same-origin session.
    //
    // Why skip them? If a CSRF interceptor calls getToken() for every request,
    // the token request itself would trigger the interceptor again, which would
    // ask for a token again, forever. Using HttpBackend breaks that loop.
    // (A side effect: the app's errorInterceptor doesn't see failures of this
    // one request either.)
    private readonly http = new HttpClient(inject(HttpBackend));

    // The saved token. `?` means it may be undefined (nothing saved yet).
    private cachedToken?: CsrfToken;
    // The token request currently in progress, so callers can share it.
    private pendingRequest?: Observable<CsrfToken>;
    // A counter that goes up every time the session changes (see clear()).
    // Each request remembers the number it started with.
    private sessionVersion = 0;

    // Returns the token as a stream. Subscribe to it to get the value.
    getToken(): Observable<CsrfToken> {
        // Already have a saved token: return it immediately, no network call.
        if (this.cachedToken) return of(this.cachedToken);
       // A request is already in progress: share it instead of starting another.
        if (this.pendingRequest) return this.pendingRequest;
        // Remember which session this request belongs to.
        const version = this.sessionVersion;

        // Build the request. `.pipe(...)` attaches steps that run in order.
        this.pendingRequest = this.http.get<CsrfToken>('/api/auth/csrf').pipe(
            // Step 1: when the response arrives, check it and save it.
            tap((token) => {
                // A response from before login or logout belongs to the old session.
                // If the counter moved while we waited, discard the token by
                // throwing, which makes the stream fail instead of saving it.
                if (version != this.sessionVersion) {
                    throw new Error('The session changed while loading the security token');
                }
                // Still the same session: save it for next time.
                this.cachedToken = token;
            }),
            // Step 2: when the stream ends (success, error, or cancelled),
            // clear the "in progress" marker.
            finalize(() => {
                // An old request must not clear a newer session's pending request.
                // Only clear if this request still belongs to the current session.
                if (version === this.sessionVersion) {
                    this.pendingRequest = undefined;
                }
            }),
            // Step 3: share. Concurrent callers share the same GET and its result.
            // bufferSize 1 = replay the latest value to late subscribers.
            // refCount true = cancel the request if every subscriber leaves.
            shareReplay({ bufferSize: 1, refCount: true }),
        );

        return this.pendingRequest;
    }

    // Forget the saved token and invalidate any request still in flight.
    // Call this after login and after logout.
    clear(): void {
        // Bump the counter so responses from before this moment are rejected.
        this.sessionVersion++;
        this.cachedToken = undefined;
        this.pendingRequest = undefined;
    }
}
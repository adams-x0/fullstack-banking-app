/*
 * SUMMARY (read this first)
 * -------------------------
 * File: src/app/core/services/session.service.ts
 *
 * The app's memory of "who is signed in right now". Any part of the app can
 * read it, and only this service changes it.
 *
 * It offers:
 *   - user, role, isAuthenticated : read-only signals about the current user.
 *   - loginHelper(user)          : establish the validated login result before routing.
 *   - getUser()                  : share session restoration across the route guards.
 *   - logout()                    : ends the session on the server, then forgets
 *                                   the user and goes to the login page.
 *   - logoutState / logoutError   : so the layout can disable repeat clicks and
 *                                   show a message if sign-out isn't confirmed.
 *
 * logout() is careful about what it does when the server can't confirm sign-out:
 *   - Server confirmed (success)        -> forget the user, go to login.
 *   - Session had already expired (401) -> same: the user IS signed out.
 *   - Anything else (network failure, a denied request) -> the outcome is
 *     UNCERTAIN, so keep the user, set a message, and let them try again.
 *
 * Only the login response or a verified /api/auth/me response establishes identity.
 * The tab's cached user is never sufficient to authorize a route.
 */

// computed   : a value worked out from other signals, updating by itself.
// inject     : asks Angular for a service (note the lowercase i).
// Injectable : marks a class as a service Angular can create and hand out.
// signal     : a reactive value that updates anything reading it when it changes.

import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
// firstValueFrom: turns a stream (Observable) into a Promise of its first value,
// so it can be used with `await`.
import {
  catchError,
  finalize,
  firstValueFrom,
  map,
  of,
  switchMap,
  shareReplay,
  type Observable,
} from 'rxjs';
import { APP_ROUTES } from '../constants/app-routes';
// `import type` brings in a type only. Types exist while building the code.
import { isSessionUser, type SessionUser } from '../models/session-user.model';
import { NotificationService } from './notification.service';
import { loginDestination } from '../guards/return-url';
import type { UserRole } from '../models/user-role.model';
// Talks to the backend's sign-in endpoints.
import { AuthService } from './auth.service';
// Fetches and remembers the CSRF token.
import { CsrfTokenService } from './csrf-token.service';
// The error class the interceptor throws, used to recognize its errors.
import { ApiError } from '../models/api-error.model';

type SessionStatus = 'initializing' | 'authenticated' | 'unauthenticated' | 'verification-error';
const expiredMessage = 'Your session expired. Please sign in again.';
const verificationMessage = 'We could not verify your session. Refresh the page to try again.';

// The three states of a sign-out attempt. A type like this allows only these
// exact words, so a typo becomes a build error.
//   idle        - nothing happening.
//   pending     - the sign-out request is running.
//   unconfirmed - it failed in a way that leaves the real outcome unknown.
type LogoutState = 'idle' | 'pending' | 'unconfirmed';

/**
 * Holds the signed-in user for the whole app.
 *
 * Navigation and the guards read the same authenticated user.
 */
// One shared copy for the whole app.
@Injectable({ providedIn: 'root' })
export class SessionService {
  // The services this one needs, supplied by Angular. `private` keeps them
  // hidden from other code. `readonly` means the property can't be reassigned.
  private readonly auth = inject(AuthService);
  private restoring?: Observable<SessionUser | null>;
  private readonly csrf = inject(CsrfTokenService);
  private readonly notifications = inject(NotificationService);
  private readonly statusValue = signal<SessionStatus>('initializing');
  readonly status = this.statusValue.asReadonly();
  private readonly router = inject(Router);

  // The writable state. Only this class can change these.
  // The signed-in user, or null when nobody is signed in.
  private readonly currentUser = signal<SessionUser | null>(null);
  private readonly logoutStateValue = signal<LogoutState>('idle');
  // A message for the user if sign-out couldn't be confirmed, or null for none.
  private readonly logoutErrorValue = signal<string | null>(null);

  readonly user = this.currentUser.asReadonly();
  readonly role = computed<UserRole | null>(() => this.currentUser()?.role ?? null);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);

  // All guards and the access-denied resolver share one check per page load.
  getUser(): Observable<SessionUser | null> {
    if (this.status() !== 'initializing') return of(this.user());
    if (this.restoring) return this.restoring;

    const request: Observable<SessionUser | null> = this.auth.getCurrentUser().pipe(
      switchMap((user) => {
        if (this.restoring !== request) return of(this.user());
        if (!isSessionUser(user)) throw new Error('Invalid session response');
        // Only /me establishes identity. A token fetch failure must not replay a write.
        return this.csrf.getToken().pipe(
          map(() => user),
          catchError(() => of(user)),
        );
      }),
      map((user) => {
        if (this.restoring === request && user) this.initUser(user);
        return this.user();
      }),
      catchError((error: unknown) => {
        if (this.restoring !== request) return of(this.user());
        this.clear();
        this.csrf.clear();
        if (!(error instanceof ApiError && error.status === 401)) {
          this.statusValue.set('verification-error');
          this.notifications.showError(verificationMessage);
        }
        return of(null);
      }),
      finalize(() => {
        if (this.restoring === request) this.restoring = undefined;
      }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    this.restoring = request;
    return request;
  }

  getRole() {
    return this.getUser().pipe(map((user) => user?.role ?? null));
  }

  isItAuthenticated() {
    return this.getUser().pipe(map((user) => user !== null));
  }

  private initUser({ userId, username, role }: SessionUser) {
    const user = { userId, username, role };
    this.setUser(user);
    try {
      sessionStorage.setItem('user', JSON.stringify(user));
    } catch {
      // Storage may be disabled. The in-memory session is authoritative.
    }
  }

  loginHelper(user: SessionUser) {
    this.initUser(user);
    this.logoutStateValue.set('idle');
    this.logoutErrorValue.set(null);
    const message = this.notifications.error();
    if (message === expiredMessage || message === verificationMessage) this.notifications.clear();
  }

  handleSessionExpiration() {
    if (!this.isAuthenticated()) return;
    this.clear();
    this.csrf.clear();
    this.logoutStateValue.set('idle');
    this.logoutErrorValue.set(null);
    this.notifications.showError(expiredMessage);
    if (this.router.url.split(/[?#]/)[0] !== APP_ROUTES.login) {
      void this.router.navigateByUrl(loginDestination(this.router, this.router.url), {
        replaceUrl: true,
      });
    }
  }

  readonly logoutState = this.logoutStateValue.asReadonly();
  readonly logoutError = this.logoutErrorValue.asReadonly();

  // Stores the signed-in user (or null). `: void` means it returns nothing.
  setUser(user: SessionUser | null): void {
    this.restoring = undefined;
    this.currentUser.set(user);
    this.statusValue.set(user ? 'authenticated' : 'unauthenticated');
  }

  // Forgets the user on this device. It does not tell the server anything.
  clear(): void {
    this.setUser(null);
    try {
      sessionStorage.removeItem('user');
    } catch {
      // Clearing the in-memory user must work even when storage is blocked.
    }
  }

  // Signs the user out. `async` lets the method wait with `await`, and it returns
  // a Promise (a value that arrives later). `Promise<void>` means nothing is
  // returned when it finishes.
  async logout(): Promise<void> {
    // One request at a time, even if two components call logout().
    // (A second caller returns right away, even though sign-out is still running.)
    if (this.logoutState() === 'pending') return;
    const signingOut = this.user();
    // Start fresh: no old message, and mark the attempt as running.
    this.logoutErrorValue.set(null);
    this.logoutStateValue.set('pending');
    // try / catch: run the risky part, and handle a failure if it happens.
    try {
      // The CSRF interceptor attaches the token. A successful HTTP 204 still
      // emits a value through HttpClient, even though the response has no body.
      // `await` pauses here until the server answers.
      await firstValueFrom(this.auth.logout());
    } catch (error: unknown) {
      if (this.user() !== signingOut) return;
      // Is this the harmless case: the server says the session had already
      // expired? `&&` means "and": all three things must be true.
      // `instanceof ApiError` confirms the error is one of ours before we read it.
      const sessionAlreadyExpired =
        error instanceof ApiError &&
        error.status === 401 &&
        error.code === 'AUTHENTICATION_REQUIRED';

      if (!sessionAlreadyExpired) {
        // A network failure or a denied request leaves the backend outcome
        // uncertain. Keep the local identity and let the layout hide its data.
        this.logoutErrorValue.set(
          'We couldn’t confirm that your session ended. Please try logging out again.',
        );
        this.logoutStateValue.set('unconfirmed');
        // Stop here: do not forget the user and do not navigate.
        return;
      }

      // AuthService clears the CSRF cache on success. An expired-session
      // response skips that success handler, so clear the stale token here.
      this.csrf.clear();
    }
    if (this.user() !== signingOut) return;
    // Reached after a confirmed sign-out OR an already-expired session.
    // Forget the user on this device.
    this.clear();
    try {
      // Replace the current dashboard entry. Route guards protect any older
      // dashboard entries the user could reach with the Back button.
      // `replaceUrl: true` swaps the current history entry instead of adding one.
      await this.router.navigateByUrl(APP_ROUTES.login, { replaceUrl: true });
    } finally {
      // Keep the request marked pending until navigation finishes.
      // `finally` runs whether navigation succeeded or threw an error.
      this.logoutStateValue.set('idle');
    }
  }
}

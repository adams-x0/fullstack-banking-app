import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  catchError,
  finalize,
  firstValueFrom,
  map,
  of,
  switchMap,
  shareReplay,
  type Observable,
  defer,
  filter,
  tap,
} from 'rxjs';
import { APP_ROUTES, ROLE_HOME } from '../constants/app-routes';
import { isSessionUser, type SessionUser } from '../models/session-user.model';
import { NotificationService } from './notification.service';
import { loginDestination } from '../guards/return-url';
import type { UserRole } from '../models/user-role.model';
import { AuthService } from './auth.service';
import { CsrfTokenService } from './csrf-token.service';
import { ApiError } from '../models/api-error.model';
import { SESSION_CHANGED_KEY } from './session-change';

/**
 * Where the session check stands.
 * - `initializing`: the page just loaded and `/api/auth/me` has not answered yet.
 * - `verifying`: customer reads and writes are suspended while checking the active cookie.
 * - `authenticated` / `unauthenticated`: the server has answered.
 * - `verification-error`: the check failed for a reason other than "not signed in".
 */
type SessionStatus = 'initializing' | 'verifying' | 'authenticated' | 'unauthenticated' | 'verification-error';

const rejectedWriteMessage = 'The bank rejected your request. Check your account before submitting again.';
const expiredMessage = 'Your session expired. Please sign in again.';
const verificationMessage = 'We could not verify your session. Refresh the page to try again.';

/**
 * State of a sign-out attempt.
 * - `idle`: nothing happening.
 * - `pending`: the sign-out request is running.
 * - `unconfirmed`: it failed in a way that leaves the real outcome unknown.
 */
type LogoutState = 'idle' | 'pending' | 'unconfirmed';

/**
 * The app's record of who is signed in. Any part of the app can read it, and
 * only this service changes it.
 *
 * Three things are easy to confuse:
 * - The session cookie is held by the browser and proves the login to Spring.
 * - The `user` signal is Angular's copy of who that is, used by the layout and
 *   guards. It starts empty on every page load.
 * - The CSRF token is a separate value for write requests (`CsrfTokenService`).
 *
 * Identity is only ever established by a login response (`loginHelper`) or a
 * verified `/api/auth/me` response (`getUser`). A copy of the user is also
 * written to `sessionStorage`, but nothing reads it back, so it never
 * authorizes a route.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly auth = inject(AuthService);
  /** The session check in progress, if any, shared by every caller of `getUser`. */
  private restoring?: Observable<SessionUser | null>;
  private readonly csrf = inject(CsrfTokenService);
  private readonly notifications = inject(NotificationService);
  private readonly statusValue = signal<SessionStatus>('initializing');
  readonly status = this.statusValue.asReadonly();
  private readonly router = inject(Router);

  /** The signed-in user, or `null`. Private so only this class can change it. */
  private readonly currentUser = signal<SessionUser | null>(null);
  private readonly logoutStateValue = signal<LogoutState>('idle');
  /** Message shown when sign-out could not be confirmed, or `null`. */
  private readonly logoutErrorValue = signal<string | null>(null);

  readonly user = this.currentUser.asReadonly();
  readonly role = computed<UserRole | null>(() => this.currentUser()?.role ?? null);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);

  /**
   * Resolves who is signed in, restoring the session from `/api/auth/me` on the
   * first call after a page load.
   *
   * Every guard and the access-denied resolver call this, so the first caller
   * starts one request and the others share it (`restoring` plus `shareReplay`).
   * After the first answer, it returns the stored user without another request.
   *
   * @returns The user, or `null` if nobody is signed in or the check failed.
   *          A failure other than 401 also sets status `verification-error`
   *          and shows a banner message.
   */
  getUser(): Observable<SessionUser | null> {
    if (this.verifying) return this.verifying;
    if (this.status() !== 'initializing') return of(this.user());
    if (this.restoring) return this.restoring;

    const request: Observable<SessionUser | null> = this.auth.getCurrentUser().pipe(
      switchMap((user) => {
        // The session changed while this request was running (for example the
        // user logged in). Ignore the stale answer.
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
        // A 401 only means "not signed in". Anything else is a real failure.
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

  private verifying?: Observable<SessionUser | null>;
  private lastConflict?: string;
  private version = 0;

  /** Reauthentication can replace the server session without changing the user. */
  get sessionVersion(): number {
    return this.version;
  }

  /** Refreshes share one check, even if a view is destroyed while it runs. */
  verifyCustomerForAccountRefresh(): Observable<void> {
    return defer(() => {
      this.lastConflict = undefined;
      return this.verifySession().pipe(
        filter(user => user?.role === 'CUSTOMER' && user === this.user()),
        map(() => undefined),
      );
    });
  }

  /** Drop the entire protected outlet, including any forms and pending confirmations.
   * Recreate it only after verification. Never replay the failed HTTP operation. */
  reconcileCustomerSession(path: string, writeRejected = false): void {
    const user = this.user();
    if (this.verifying || !user || this.logoutState() !== 'idle') return;
    const conflict = user.userId + ':' + path;
    this.clear();
    // A persistent denial on a newly mounted view must not start a reload loop.
    if (this.lastConflict === conflict) {
      this.csrf.clear();
      this.statusValue.set('verification-error');
      return;
    }
    this.lastConflict = conflict;
    this.verifySession().subscribe((verified) => {
      // Reconciliation replaces the form, including any inline refusal it displayed.
      if (writeRejected && verified?.role === 'CUSTOMER' && verified.userId === user.userId) {
        this.notifications.showError(rejectedWriteMessage);
      }
    });
  }

  retryVerification(): void {
    if (this.status() !== 'verification-error') return;
    this.lastConflict = undefined;
    this.verifySession().subscribe();
  }

  private verifySession(): Observable<SessionUser | null> {
    if (this.verifying) return this.verifying;
    const previous = this.user();
    this.version++;
    this.statusValue.set('verifying');
    // A new Spring session for the same user also rotates the CSRF token.
    this.csrf.clear();
    const check: Observable<SessionUser | null> = this.auth.getCurrentUser().pipe(
      map(user => {
        if (!isSessionUser(user)) throw new Error('Invalid session response');
        return user;
      }),
      filter(() => this.verifying === check),
      tap(user => {
        if (previous?.userId === user.userId && previous.username === user.username &&
            previous.role === user.role) {
          this.setUser(previous);
        } else {
          this.initUser(user);
        }
        if (user.role !== 'CUSTOMER') {
          void this.router.navigateByUrl(ROLE_HOME[user.role], { replaceUrl: true });
        }
      }),
      map(() => this.user()),
      catchError((error: unknown) => {
        if (this.verifying !== check) return of(null);
        this.clear();
        if (error instanceof ApiError && error.status === 401) {
          void this.router.navigateByUrl(loginDestination(this.router, this.router.url), {
            replaceUrl: true,
          });
        } else {
          this.statusValue.set('verification-error');
        }
        return of(null);
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    this.verifying = check;
    return check;
  }

  /** Like `getUser`, but emits only the role, or `null`. Used by the role guards. */
  getRole() {
    return this.getUser().pipe(map((user) => user?.role ?? null));
  }

  /** Like `getUser`, but emits only whether someone is signed in. */
  isItAuthenticated() {
    return this.getUser().pipe(map((user) => user !== null));
  }

  private initUser({ userId, username, role }: SessionUser) {
    // Copy only the known fields so nothing extra from the response is kept.
    const user = { userId, username, role };
    this.setUser(user);
    try {
      sessionStorage.setItem('user', JSON.stringify(user));
    } catch {
      // Storage may be disabled. The in-memory session is authoritative.
    }
  }

  /**
   * Records a successful login. Call it before navigating, so the guards see
   * the signed-in user. Also resets sign-out state and removes a leftover
   * "session expired" or "could not verify" banner.
   */
  loginHelper(user: SessionUser) {
    this.lastConflict = undefined;
    this.initUser(user);
    this.logoutStateValue.set('idle');
    this.logoutErrorValue.set(null);
    const message = this.notifications.error();
    if (message === expiredMessage || message === verificationMessage) this.notifications.clear();
    this.announceSessionChange();
  }

  /**
   * Called by `errorInterceptor` when the server rejects a request because the
   * session ended. Signs the user out locally, tells them, and sends them to
   * `/login` with the current page as `returnUrl`.
   *
   * Does nothing if nobody is signed in, so several failing requests at once
   * trigger it only once.
   */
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

  /** Progress of a sign-out attempt, so the layout can disable repeat clicks. */
  readonly logoutState = this.logoutStateValue.asReadonly();
  /** Message to show when sign-out could not be confirmed, or `null`. */
  readonly logoutError = this.logoutErrorValue.asReadonly();

  /** Stores the signed-in user, or `null`, and updates the session status. */
  setUser(user: SessionUser | null): void {
    // Drop any session check still in flight: its answer is now out of date.
    this.restoring = undefined;
    this.verifying = undefined;
    this.version++;
    if (user !== this.user() && this.notifications.error() === rejectedWriteMessage) {
      this.notifications.clear();
    }
    this.currentUser.set(user);
    this.statusValue.set(user ? 'authenticated' : 'unauthenticated');
  }

  /** Forgets the user on this device. It does not tell the server anything. */
  clear(): void {
    this.setUser(null);
    try {
      sessionStorage.removeItem('user');
    } catch {
      // Clearing the in-memory user must work even when storage is blocked.
    }
  }

  /**
   * Signs the user out on the server, then forgets them locally and goes to
   * the login page.
   *
   * The local user is only forgotten when the server's answer is known:
   * - Confirmed, or the session had already expired (401): the user is signed
   *   out, so clear them and navigate.
   * - Anything else (network failure, denied request): the outcome is uncertain.
   *   Keep the user, set `logoutError` and state `unconfirmed`, and let them retry.
   *
   * Calls while a sign-out is already `pending` return immediately.
   */
  async logout(): Promise<void> {
    if (this.logoutState() === 'pending') return;
    // Remember who started the sign-out. If the user changes while the request
    // is running (another login or an expiry), this attempt no longer applies.
    const signingOut = this.user();
    this.logoutErrorValue.set(null);
    this.logoutStateValue.set('pending');
    try {
      // The CSRF interceptor attaches the token. A successful HTTP 204 still
      // emits a value through HttpClient, even though the response has no body.
      await firstValueFrom(this.auth.logout());
    } catch (error: unknown) {
      if (this.user() !== signingOut) return;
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
        return;
      }

      // AuthService clears the CSRF cache on success. An expired-session
      // response skips that success handler, so clear the stale token here.
      this.csrf.clear();
    }
    if (this.user() !== signingOut) return;
    this.clear();
    this.announceSessionChange();
    try {
      // Replace the current dashboard entry. Route guards protect any older
      // dashboard entries the user could reach with the Back button.
      await this.router.navigateByUrl(APP_ROUTES.login, { replaceUrl: true });
    } finally {
      // Keep the request marked pending until navigation finishes, even if
      // navigation throws.
      this.logoutStateValue.set('idle');
    }
  }

  private announceSessionChange() {
    try {
    //   Other same-origin tabs receive a storage event. Only publish a marker.
    //   The recipient must ask Spring who is signed in.
      localStorage.setItem(SESSION_CHANGED_KEY, crypto.randomUUID());
    } catch {
    //   Storage can be disabled. Login and Logout still work locally.
    //   Explicit account refresh still verifies the session with Spring.
    }
  }
}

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
 *   - setUser(user) / clear()     : set or forget the user. The login page calls
 *                                   setUser after a successful sign-in.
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
 * The user is held in memory only. A page reload empties it, so something at
 * start-up must call AuthService.getCurrentUser() and then setUser() to restore it.
 */

// computed   : a value worked out from other signals, updating by itself.
// inject     : asks Angular for a service (note the lowercase i).
// Injectable : marks a class as a service Angular can create and hand out.
// signal     : a reactive value that updates anything reading it when it changes.

import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
// firstValueFrom: turns a stream (Observable) into a Promise of its first value,
// so it can be used with `await`.
import { firstValueFrom } from 'rxjs';
import { APP_ROUTES } from '../constants/app-routes';
// `import type` brings in a type only. Types exist while building the code.
import type { SessionUser } from '../models/session-user.model';
import type { UserRole } from '../models/user-role.model';
// Talks to the backend's sign-in endpoints.
import { AuthService } from './auth.service';
// Fetches and remembers the CSRF token.
import { CsrfTokenService } from './csrf-token.service';
// The error class the interceptor throws, used to recognize its errors.
import { ApiError } from '../models/api-error.model';

// The three states of a sign-out attempt. A type like this allows only these
// exact words, so a typo becomes a build error.
//   idle        - nothing happening.
//   pending     - the sign-out request is running.
//   unconfirmed - it failed in a way that leaves the real outcome unknown.
type LogoutState = 'idle' | 'pending' | 'unconfirmed';

/**
 * Holds the signed-in user for the whole app.
 *
 * Navigation reads `role()` to decide which links to show. The login feature
 * should call `setUser()` with the user returned by AuthService.login() (and on
 * start-up with AuthService.getCurrentUser()), after checking the role with
 * `isUserRole()` from user-role.model.ts.
 */
// One shared copy for the whole app.
@Injectable({ providedIn: 'root' })
export class SessionService {
  // The services this one needs, supplied by Angular. `private` keeps them
  // hidden from other code. `readonly` means the property can't be reassigned.
  //private readonly auth = inject(AuthService); //TODO: commenting this out is stopgap measure to prevent circular dependency runtime error
  private readonly csrf = inject(CsrfTokenService)
  private readonly router = inject(Router);

  // The writable state. Only this class can change these.
  // The signed-in user, or null when nobody is signed in.
  private readonly currentUser = signal<SessionUser | null>(null);
  private readonly logoutStateValue = signal<LogoutState>('idle')
  // A message for the user if sign-out couldn't be confirmed, or null for none.
  private readonly logoutErrorValue = signal<string | null>(null);

    // Read-only views for everyone else. They can read these but not change them,
  // so every change goes through the methods below.
  //TODO: clear sessionstorage when needed?

  readonly user = this.currentUser.asReadonly(); //surprisingly this isn't needed to compile, my substitute function did work
  // The user's role, or null if nobody is signed in. `computed` recalculates
  // by itself whenever the user changes. `?.` safely reads `role` when there is
  // a user, and `?? null` supplies null otherwise.
  readonly role = computed<UserRole | null>(() => this.currentUser()?.role ?? null); //must be kept for compatibility it seems
  // True when a user is stored. `!== null` means "is not null".
  readonly isAuthenticated = computed(() => this.currentUser() !== null); //must be kept for compatibility (for showing logout button or not)

  getRole() {
    /*
    let foobar2 = sessionStorage.getItem("user");
    if (foobar2) {
      return JSON.parse(foobar2).role;
    } else {
      let foobar = this.auth.getCurrentUser();
      foobar.subscribe({
        next: (x) => {
          this.setUser(x as SessionUser);
          sessionStorage.setItem("user", JSON.stringify(x as SessionUser));
          return (x as SessionUser).role;
        }
      })
    }
      */

    return this.getUser().role;
  }
/*
  user() {
    return this.getUser();
  }
    */

  getUser() {
    //let auth = inject(AuthService)
    let auth = this.injector.get(AuthService)
    let foobar = sessionStorage.getItem("user");
    /*
    this.auth.getCurrentUser().subscribe({
      next: (x) => {
        console.log(x as SessionUser);
      }
    });
    */
    if (foobar != null) {
      return JSON.parse(foobar);
    } else {
      let foo2 = auth.getCurrentUser();
      foo2.subscribe({
        next: (x) => {
          return x as SessionUser;
        }
      })
    }
  }

  initUser(x : SessionUser) {
    this.setUser(x);
    sessionStorage.setItem("user", JSON.stringify(x));
  }

  isItAuthenticated() {
    //let auth = inject(AuthService);
    let auth = this.injector.get(AuthService)
    if (sessionStorage.getItem("user")) {
      return new Observable((subscriber) => {
        subscriber.next(true);
      });
    } else {
      let foobar = auth.getCurrentUser();
      foobar.subscribe({
        next: (x) => {
          this.setUser(x as SessionUser);
          sessionStorage.setItem("user", JSON.stringify(x as SessionUser));
        }
      })
      return foobar.pipe(
        map((x) => x != null)
      )
    }
  }




/*
  async afterConstructor() {
    this.setUser(await firstValueFrom(this.auth.getCurrentUser()) as SessionUser);
  }
    */

  constructor(private injector: Injector) {
    let auth = this.injector.get(AuthService);
    let foobar = sessionStorage.getItem("user");
    if (foobar != null) {
      this.setUser(JSON.parse(foobar));
    } else {
      let foo2 = auth.getCurrentUser();
      foo2.subscribe({
        next: (x) => {
          this.setUser(x as SessionUser);
          sessionStorage.setItem("user", JSON.stringify(x as SessionUser));
        }
      })
    }
  }

  //TODO: should I use sessionstorage here?
  setUser(user: SessionUser | null): void {
    //console.log(user); //debug
    this.currentUser.set(user);
    //console.log(this.isAuthenticated()); //debug
  }

  clear(): void {
    //console.log("clear"); //debug
    //console.log(this.user); //debug
    this.setUser(null);
    sessionStorage.clear(); //added
  }

  /**
   * Ends the Spring session through AuthService.logout() (csrfInterceptor adds
   * the CSRF token), clears the local user, and returns to the sign-in page.
   * The local session is cleared even if the request fails, e.g. because the
   * session had already expired.
   */
  async logout(): Promise<void> {
    let auth = this.injector.get(AuthService);
    try {
      await firstValueFrom(auth.logout(), { defaultValue: undefined });
    } catch {
      // Nothing else to do: the user is signed out locally either way.
    }
    this.clear();
    await this.router.navigateByUrl(APP_ROUTES.login);
  }

  loginHelper(theInput : SessionUser) {
    this.clear();
    this.initUser(theInput);
  }

  handleSessionExpiration() {
    this.clear();
  }


    //hopefully this doesn't run until after the constructor, thus guaranteeing that authentication status check doesn't take shorter than authstatus retrieval
  //appears not to have worked
  /*
  checkAuthStatus() : boolean {
    if (this.authStatus == null) {
      this.firstLoadUser.subscribe({
        next: (x) => {
          if (x != null) {
            this.authStatus = true;
          } else {
            this.authStatus = false;
          }
        }
      })
    }
    return this.authStatus as boolean;
  }
    */

  // The layout can read these signals to hide protected content, disable
  // repeated clicks, and show a message if logout cannot be confirmed.
  readonly logoutState = this.logoutStateValue.asReadonly();
  readonly logoutError = this.logoutErrorValue.asReadonly();

  // Stores the signed-in user (or null). `: void` means it returns nothing.
  setUser(user: SessionUser | null): void {
    this.currentUser.set(user);
  }

  // Forgets the user on this device. It does not tell the server anything.
  clear(): void {
    this.setUser(null);
  }

  // Signs the user out. `async` lets the method wait with `await`, and it returns
  // a Promise (a value that arrives later). `Promise<void>` means nothing is
  // returned when it finishes.
  async logout(): Promise<void> {
    // One request at a time, even if two components call logout().
    // (A second caller returns right away, even though sign-out is still running.)
    if (this.logoutState() === 'pending') return;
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
          "We couldn’t confirm that your session ended. Please try logging out again.",
        );
        this.logoutStateValue.set('unconfirmed')
        // Stop here: do not forget the user and do not navigate.
        return;
      }

      // AuthService clears the CSRF cache on success. An expired-session
      // response skips that success handler, so clear the stale token here.
      this.csrf.clear();
    }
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
      this.logoutStateValue.set('idle')
    }
  }
    */
}


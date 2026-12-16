/*
 * SUMMARY (read this first)
 * -------------------------
 * File: the AccessDenied component (access-denied.ts), next to access-denied.html.
 *
 * This is the page people land on when they are not allowed to open a route
 * or perform an action. It does not decide who is allowed (guards and the
 * backend do that). It only helps the visitor recover. The class gives the
 * template what it needs to offer the right way out:
 *   - dashboardUrl    : the signed-in user's own home page, if their role is
 *                       one the app knows. null otherwise.
 *   - isAuthenticated : whether a session exists at all.
 *   - loginUrl        : where to sign in.
 *   - logout()        : a recovery button for a session that can't be used
 *                       (for example, a role the app doesn't recognise).
 *   - signingOut / recoveryError : state for that button.
 */

// Component : the decorator that turns a class into an Angular component.
// computed  : creates a value that is worked out from other signals and updates
//             automatically when they change.
// inject    : asks Angular for a service (note the lowercase i).
// signal    : creates a reactive value that updates the template when it changes.
import { Component, computed, inject, signal } from '@angular/core';
// RouterLink: lets the template make links that move around the app without a reload.
import { RouterLink } from '@angular/router';
// APP_ROUTES: the shared table of the app's URLs.
// ROLE_HOME : a lookup table from each role to that role's home page URL.
import { APP_ROUTES, ROLE_HOME } from '../../../../core/constants/app-routes';
// Keeps the signed-in user, and knows how to end the session.
import { SessionService } from '../../../../core/services/session.service';
// Shared display component for a message.
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';

// `@Component({...})` tells Angular how this component works.
@Component({
  selector: 'app-access-denied',
  standalone: true,
    // The components and directives the template may use.
  imports: [RouterLink, ErrorMessage],
  templateUrl: './access-denied.html',
  styleUrl: './access-denied.css',
})
export class AccessDenied {
    // The session service, supplied by Angular. `private` keeps it out of the
  // template. `readonly` means the property can't be reassigned.
  private readonly session = inject(SessionService);
  // An unconfirmed backend logout is reported through this signal.
  // The page's recoveryError still handles a rejected recovery action.
  protected readonly logoutError = this.session.logoutError

    // The URL of the login page. `protected` lets the template read it but hides
  // it from other code.
  protected readonly loginUrl = APP_ROUTES.login;
  // The explanation shown to the user. Written here, in the frontend, so it is
  // always safe and consistent. (A `+` joins two pieces of text.)
  protected readonly message =
    'You do not have permission to access this page or perform this action. ' +
    'Please return to your dashboarrd or contact an administrator if you believe this is an error';

  // Whether someone is signed in. This is the session service's own signal, shared
  // as is, so the template can read it by calling isAuthenticated().
  protected readonly isAuthenticated = this.session.isAuthenticated;

  // True while the sign-out request is running (disable the button).
  protected readonly signingOut = signal(false);
    // Text to show if signing out fails. '' means "no problem".
  protected readonly recoveryError = signal('')

  // The signed-in user's home page, or null when there isn't a trustworthy one.
  // `computed` re-runs by itself whenever the session's role changes.
  protected readonly dashboardUrl = computed(
    () => {
      if (!this.isAuthenticated()) return null;
      // The current user's role, as the session knows it.
      const role = this.session.role();

      // Check the runtime value before looking up a URL. A missing or unexpected
      // role takes the session-recovery path instead of opening a protected route.
      // `||` means "or": true when the role is any of the three known ones.
      if (role === 'CUSTOMER' || role === 'EMPLOYEE' || role === 'ADMIN') {
        return ROLE_HOME[role]
    }

    return null;
  });

  // Signs the user out. `async` means the method can wait for slow work with
  // `await`, and it returns a Promise (a value that arrives later). `Promise<void>`
  // means it returns nothing useful when it finishes.
  protected async logout(): Promise<void> {
    // Ignore another click while sign-out is already running.
    if (this.signingOut()) return;

    this.signingOut.set(true);
    this.recoveryError.set('');

    // try / catch / finally: run the risky part, handle a failure, and always
    // tidy up afterwards.
    try {
      // The user explicitly chose to log out, SessionService owns the session
      // cleanup and navigation, so this page delegates both to it.
      // `await` pauses here until sign-out finishes (or fails).
      await this.session.logout();
    } catch {
      // The sign-out failed. Show a safe message instead of the raw error.
      this.recoveryError.set('Could not complete the sign-out flow. Please try again.');
    } finally {
     // Runs whether it succeeded or failed: allow the button to be used again.
      this.signingOut.set(false);
    }
  }
}

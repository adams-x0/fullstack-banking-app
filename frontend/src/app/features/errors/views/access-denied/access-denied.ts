import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES, ROLE_HOME } from '../../../../core/constants/app-routes';
import { isUserRole } from '../../../../core/models/user-role.model';
import { SessionService } from '../../../../core/services/session.service';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';

/**
 * Page shown when a signed-in user opens a route their role does not allow
 * (the role guards redirect here).
 *
 * It does not decide who may do what. The guards and the backend do that. It
 * only helps the visitor recover, by offering the right way out:
 * - signed in with a known role: back to their own dashboard
 * - not signed in: to the login page
 * - signed in but with no usable role: a log-out button, because there is no
 *   safe dashboard to send them to
 */
@Component({
  selector: 'app-access-denied',
  standalone: true,
  imports: [RouterLink, ErrorMessage],
  templateUrl: './access-denied.html',
  styleUrl: './access-denied.css',
})
export class AccessDenied {
  private readonly session = inject(SessionService);
  /** Set when a logout request could not be confirmed, so the user knows to retry. */
  protected readonly logoutError = this.session.logoutError;

  protected readonly loginUrl = APP_ROUTES.login;
  /** Fixed frontend text, so the wording is always safe and consistent. */
  protected readonly message =
    'You do not have permission to access this page or perform this action. ' +
    'Contact an administrator if you believe this is an error.';

  /** The session service's own signal, shared as is. */
  protected readonly isAuthenticated = this.session.isAuthenticated;

  /** True while the sign-out request runs. Disables the button. */
  protected readonly signingOut = signal(false);
  /** Text shown if the recovery sign-out fails, or `''` for none. */
  protected readonly recoveryError = signal('');

  /**
   * The signed-in user's home page, or `null` when there is no trustworthy one
   * (signed out, or a role this app does not recognise).
   */
  protected readonly dashboardUrl = computed(() => {
    if (!this.isAuthenticated()) return null;
    const role = this.session.role();

    // Check the runtime value before looking up a URL. A missing or unexpected
    // role takes the session-recovery path instead of opening a protected route.
    return isUserRole(role) ? ROLE_HOME[role] : null;
  });

  /**
   * Signs the user out so they can start over with a usable session.
   * `SessionService.logout()` owns the session cleanup and the navigation to
   * sign-in, so this page only tracks progress and reports a failure.
   */
  protected async logout(): Promise<void> {
    if (this.signingOut()) return;

    this.signingOut.set(true);
    this.recoveryError.set('');

    try {
      await this.session.logout();
    } catch {
      // Show a safe message instead of the raw error.
      this.recoveryError.set('Could not complete the sign-out flow. Please try again.');
    } finally {
      this.signingOut.set(false);
    }
  }
}
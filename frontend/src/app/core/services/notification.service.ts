import { Injectable, signal } from '@angular/core';

/**
 * Holds the single app-wide error message shown in the global banner.
 *
 * Producers and the banner never reference each other; they only share this
 * service. `providedIn: 'root'` gives the whole app one instance, which is why
 * a message set by the interceptor appears in the banner rendered by `app.html`.
 *
 * - Producers: `errorInterceptor` (failed API calls) and `SessionService`
 *   (expired session, or a session that could not be verified).
 * - Consumer: `app.html` reads `error()` and renders `ErrorMessage`. Its
 *   Dismiss button calls `clear()`.
 *
 * Limits: only one message is kept, so a new one replaces the old one, and
 * nothing clears it automatically.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  /** The message, or `null` for "no error". Private so only this service can change it. */
  private readonly currentError = signal<string | null>(null);

  /**
   * Read-only view of the current message. Templates that call `error()` update
   * automatically, but cannot set it, so every change goes through
   * `showError` or `clear`.
   */
  readonly error = this.currentError.asReadonly();

  /** Shows `message` in the banner, replacing any message already there. */
  showError(message: string): void {
    this.currentError.set(message);
  }

  /** Hides the banner. */
  clear(): void {
    this.currentError.set(null);
  }
}

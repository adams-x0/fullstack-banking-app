import { input, output, Component } from '@angular/core';

/**
 * Presentational banner for a page-level or request-level error.
 *
 * This component only displays what it is given. It does not know where the
 * message came from and it never clears itself: the parent owns the message
 * and decides what "dismiss" means.
 *
 * Typical parents:
 * - `app.html` renders the global banner from `NotificationService.error()`
 *   and clears it when `dismissed` fires.
 * - Feature views (login, account list, access denied) render it from their
 *   own signal, usually without a Dismiss button.
 *
 * For a message tied to a single form field, use `FormError` instead.
 */
@Component({
  selector: 'app-error-message',
  standalone: true,
  templateUrl: './error-message.html',
  styleUrl: './error-message.css',
})
export class ErrorMessage {
  /** User-facing text to display. Callers pass safe text, never a raw server response. */
  readonly message = input.required<string>();

  /** Optional bold heading shown above the message. Omitted when not provided. */
  readonly title = input<string>();

  /** Shows the Dismiss button when true. Off by default so the banner is read-only. */
  readonly dismissible = input(false);

  /** Text of the dismiss button, overridable for context or translation. */
  readonly dismissLabel = input('Dismiss');

  /**
   * Emits when the user clicks the dismiss button. The component does not hide
   * itself; the parent must remove it (for example `notifications.clear()`).
   */
  readonly dismissed = output<void>();
}

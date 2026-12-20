import { computed, input, Component } from '@angular/core';

/**
 * Validation messages shown next to one form field.
 *
 * Combines two sources into a single list so the field shows each problem once:
 * - client messages: produced by Angular validators in the browser
 *   (for example "Enter your password.")
 * - server messages: field errors returned by the API after a submit
 *
 * Page-level failures such as a rejected sign-in belong in `ErrorMessage`,
 * not here.
 */
@Component({
  selector: 'app-form-error',
  standalone: true,
  templateUrl: './form-error.html',
  styleUrl: './form-error.css',
})
export class FormError {
  /**
   * Id for the message container. The input element references it through
   * `aria-describedby`, so screen readers read the error together with the field.
   */
  readonly messageId = input.required<string>();

  /** Messages from client-side validation. */
  readonly clientMessages = input<readonly string[]>([]);

  /** Messages returned by the backend for this field. */
  readonly serverMessages = input<readonly string[]>([]);

  /**
   * Whether messages may be displayed. The parent sets this so errors do not
   * appear before the user has interacted with the field.
   */
  readonly show = input(false);

  /**
   * Final list to render: client messages first, then server messages, with
   * whitespace trimmed, blanks removed and duplicates collapsed. Recomputed
   * only when one of the two input lists changes.
   */
  protected readonly messages = computed(() => {
    const messages = [...this.clientMessages(), ...this.serverMessages()].map((message) =>
      message.trim(),
    );
    return [...new Set(messages.filter(Boolean))];
  });
}
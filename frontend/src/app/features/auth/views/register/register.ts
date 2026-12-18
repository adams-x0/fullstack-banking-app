import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { AuthService, type RegisterRequest } from '../../../../core/services/auth.service';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { FormError } from '../../../../shared/components/form-error/form-error';

/**
 * Names of the form fields. Derived from `RegisterRequest`, so a typo or a
 * field the backend does not know becomes a build error.
 */
type RegistrationField = keyof RegisterRequest;

/** Everything the template needs to draw one field. */
interface FieldConfig {
  /** Request field name, also the key of the form control. */
  name: RegistrationField;
  label: string;
  type: 'text' | 'email' | 'password';
  /** Lets browsers and password managers fill the field correctly. */
  autoComplete: string;
  /** Longest allowed value. Matches the backend's limit. */
  maxLength: number;
}

/**
 * Sign-up page.
 *
 * Validates in the browser for instant feedback, then calls
 * `AuthService.register`. Spring validates everything again and alone knows
 * rules such as "username already taken". Registration does not sign the user
 * in: on success the page shows a confirmation and a link to the login page.
 *
 * Errors are shown on this page, not in the shared banner, because
 * `AuthService` marks the request `HANDLE_ERROR_INLINE`. Each field can show two
 * kinds of message, combined by `FormError`:
 * - client messages: from the browser's rules, once the user has visited the field
 * - server messages: from the backend, after a failed submit
 */
@Component({
  selector: 'app-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ErrorMessage, FormError],
  templateUrl: './register.html',
})
export class Register {
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  // `nonNullable` makes controls reset to '' instead of null, so values are always strings.
  private readonly formBuilder = inject(FormBuilder).nonNullable;

  /** Target of the "sign in" link shown after registering. */
  protected readonly loginUrl = APP_ROUTES.login;

  /**
   * The five fields, in display order. The template loops over this list, so
   * adding a field here (and in the form below) is enough to draw it.
   */
  protected readonly fields: readonly FieldConfig[] = [
    { name: 'username', label: 'Username', type: 'text', autoComplete: 'username', maxLength: 50 },
    {
      name: 'firstName',
      label: 'First name',
      type: 'text',
      autoComplete: 'given-name',
      maxLength: 100,
    },
    {
      name: 'lastName',
      label: 'Last name',
      type: 'text',
      autoComplete: 'family-name',
      maxLength: 100,
    },
    { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', maxLength: 254 },
    {
      name: 'password',
      label: 'Password',
      type: 'password',
      autoComplete: 'new-password',
      maxLength: 128,
    },
  ];

  /**
   * Client-side rules. They give immediate feedback only; the backend still
   * validates the request. Each entry is `[startingValue, [rules]]`.
   *
   * `pattern(/\S/)` requires at least one non-whitespace character, so an empty
   * or spaces-only value is rejected.
   */
  protected readonly form = this.formBuilder.group({
    username: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)]],
    firstName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(8),
        Validators.maxLength(128),
        // At least one lowercase letter, one uppercase letter and one digit.
        // Each (?=...) is a look-ahead: it checks that something appears
        // somewhere in the text without consuming it.
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])[\s\S]*$/),
      ],
    ],
  });

  /** True while the request runs. Disables the button and blocks double submits. */
  protected readonly submitting = signal(false);
  /** True once the account was created, to show the confirmation instead of the form. */
  protected readonly registered = signal(false);
  /** Form-level message such as "That username is already taken.", or `''` for none. */
  protected readonly errorMessage = signal('');
  /** Backend messages keyed by field name. Most fields have none, hence `Partial`. */
  protected readonly fieldErrors = signal<Partial<Record<RegistrationField, string>>>({});

  /**
   * Browser-side messages for one field, as a list (empty means no problem).
   * Stays quiet until the user has visited the field or tried to submit, and
   * returns only the most basic broken rule so the user fixes one thing at a time.
   */
  protected clientMessages(field: FieldConfig): string[] {
    const control = this.form.controls[field.name];
    if (!control.touched) return [];
    // Angular's length validators report lowercase error keys in hasError().
    if (control.hasError('required')) {
      return [`Enter your ${field.label.toLowerCase()}.`];
    }
    if (control.hasError('email')) {
      return ['Enter a valid email address'];
    }
    if (control.hasError('minlength')) {
      return ['Use at least 8 characters for your password.'];
    }
    if (control.hasError('maxlength')) {
      return [`Use no more than ${field.maxLength} characters.`];
    }
    if (control.hasError('pattern')) {
      // The same rule name means different things: for the password it is
      // "missing a letter case or digit", for other fields "only spaces".
      return field.name === 'password'
        ? ['Include an uppercase letter, a lowercase letter, and a digit.']
        : [`Enter your ${field.label.toLowerCase()}.`];
    }

    return [];
  }

  /** The backend's message for one field, as a list (empty means none). */
  protected serverMessages(field: RegistrationField): string[] {
    const message = this.fieldErrors()[field];
    return message ? [message] : [];
  }

  /**
   * Removes the backend's message for one field. Called on every keystroke: an
   * error about the old value no longer applies once the user edits it.
   */
  protected clearFieldError(field: RegistrationField): void {
    if (this.fieldErrors()[field]) {
      this.fieldErrors.update((errors) => ({ ...errors, [field]: undefined }));
    }
  }

  /**
   * Handles form submission. Three outcomes:
   * - Invalid input: mark every field as touched so the template shows its
   *   messages, and return without calling the API.
   * - Rejected request: show per-field messages next to their inputs and the
   *   overall message above the form. Both are frontend-written text.
   * - Success: clear the form (including the password) and show the confirmation.
   */
  protected submit(): void {
    // Ignore the click if a request is running or the account already exists.
    if (this.submitting() || this.registered()) return;

    this.errorMessage.set('');
    this.fieldErrors.set({});

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.submitting.set(true);

    // getRawValue() has the same shape as RegisterRequest. Nothing is sent
    // until subscribe() below.
    this.auth
      .register(this.form.getRawValue())
      .pipe(
        // The saved DestroyRef is needed because this runs outside the constructor.
        takeUntilDestroyed(this.destroyRef),
        // Re-enable the button however the request ends.
        finalize(() => this.submitting.set(false)),
      )
      .subscribe({
        next: () => {
          this.form.reset();
          this.registered.set(true);
        },
        error: (error: unknown) => {
          if (error instanceof ApiError) {
            this.fieldErrors.set(error.fieldErrors);
            this.errorMessage.set(error.message);
            return;
          }

          // Not one of ours: use a generic message so raw errors are never shown.
          this.errorMessage.set('Registration could not be completed. Please try again.');
        },
      });
  }
}
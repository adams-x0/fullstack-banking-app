/*
 * SUMMARY (read this first)
 * -------------------------
 * File: the Register component (register.ts), next to register.html.
 *
 * This is the sign-up form's logic. It:
 *   1. Describes the five fields once (`fields`), so the template can draw a
 *      label, an input and an error area for each one with a loop.
 *   2. Validates in the browser for instant feedback (required, length, email,
 *      password strength). Spring still validates everything again, and it alone
 *      knows rules such as "username already taken".
 *   3. On submit, calls AuthService.register(...). That request is marked
 *      HANDLE_ERROR_INLINE, so the shared banner stays quiet and THIS component
 *      shows every failure.
 *   4. Shows two kinds of messages per field:
 *        clientMessages - from the browser's own rules, while the user types.
 *        serverMessages - from the backend, after a failed submit.
 *   5. On success, clears the form and sets `registered` so the template can
 *      show a "now sign in" message with a link to the login page.
 */

// Component  : the decorator that turns a class into an Angular component.
// DestroyRef : lets code know when this component is destroyed (removed).
// inject     : asks Angular for a service (note the lowercase i).
// signal     : creates a reactive value that updates the template when it changes.
import { Component, DestroyRef, inject, signal } from '@angular/core';
// takeUntilDestroyed: ends a stream automatically when the component is destroyed.
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
// Reactive-forms tools:
//  - FormBuilder        : a helper that builds a form from a short description.
//  - ReactiveFormsModule: makes the form directives (formGroup etc.) usable in the template.
//  - Validators         : ready-made rules such as required and maxLength.
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
// RouterLink: lets the template make links that move around the app without a reload.
import { RouterLink } from '@angular/router';
// finalize: runs code when a stream ends for ANY reason (success, error, cancelled).
import { finalize } from 'rxjs';
// The shared table of the app's URLs, so links are written in one place.
import { APP_ROUTES } from '../../../../core/constants/app-routes';
// The error class the interceptor throws, used to recognize its errors.
import { ApiError } from '../../../../core/models/api-error.model';
// `type RegisterRequest` imports only the TYPE, which exists while building the code.
import { AuthService, type RegisterRequest } from '../../../../core/services/auth.service';
// Shared display components the template can use.
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { FormError } from '../../../../shared/components/form-error/form-error';

// `keyof RegisterRequest` means "any one of that interface's field names", so
// this type is: 'username' | 'password' | 'firstName' | 'lastName' | 'email'.
// A typo in a field name becomes a build error instead of a silent bug.
type RegistrationField = keyof RegisterRequest;

// What the template needs to know to draw one field.
interface FieldConfig {
  // Which request field this is. Also, the key of the form control.
  name: RegistrationField;
  // The text shown in the label.
  label: string;
  // The kind of input box (text, email, or a hidden-characters password box).
  type: 'text' | 'email' | 'password';
  // A hint that lets browsers and password managers fill the field in correctly.
  autoComplete: string;
  // The longest value allowed.
  maxLength: number;
}

// `@Component({...})` tells Angular how this component works.
@Component({
  // The custom HTML tag for this component: <app-register />.
  selector: 'app-register',
  standalone: true,
  // The components and directives the template may use.
  imports: [ReactiveFormsModule, RouterLink, ErrorMessage, FormError],
  templateUrl: './register.html',
})
export class Register {
  // The services this component needs, supplied by Angular.
  // `private` keeps them out of the template. `readonly` means the property
  // can't be reassigned.
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  // `.nonNullable` gives a builder whose controls reset to their starting value
  // ('') instead of null, so the form values are always strings.
  private readonly formBuilder = inject(FormBuilder).nonNullable;

  // The URL of the login page, for the "sign in" link after registering.
  // `protected` lets the template read it but hides it from other code.
  protected readonly loginUrl = APP_ROUTES.login;

  //   The template uses this list to render a label, input, and error area
  //   for each field. Each name also matches a key in the Spring request.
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

  // Client validation gives immediate feedback. Spring still validates
  // the submitted request and checks rules such as username uniqueness.
  //
  // Each entry is [startingValue, [list of rules]]. The rules MUST be inside
  // their own square brackets: after the starting value, a form entry accepts
  // only one rules slot (the next slot is for a different kind, async rules).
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
        // Each (?=...) is a "look-ahead": it checks that something appears
        // somewhere in the text without using it up. [\s\S]* then accepts any
        // characters.
        Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])[\s\S]*$/),
      ],
    ],
  });

  // About Validators.pattern(/\S/) above: a capital \S means "a character that is
  // NOT whitespace". The value must contain at least one, so an empty or
  // spaces-only entry is rejected. (A lowercase \s means a whitespace character,
  // which would instead demand a space in every value.)

  // True while the registration request is running.
  protected readonly submitting = signal(false);
  // True after the account was created, so the template can show the success message.
  protected readonly registered = signal(false);
  // A form-level message, such as "That username is already taken." '' means none.
  protected readonly errorMessage = signal('');
  // Messages from the backend, keyed by field name, e.g. { email: 'Enter a valid ...' }.
  // Partial<...> means any field may be missing, because most fields have no error.
  protected readonly fieldErrors = signal<Partial<Record<RegistrationField, string>>>({});

  // The browser-side messages for one field. Returns a list (empty = no problem).
  protected clientMessages(field: FieldConfig): string[] {
    // Find this field's control in the form, by name.
    const control = this.form.controls[field.name];
    // Stay quiet until the user has visited the field (or tried to submit).
    if (!control.touched) return [];
    // Check the broken rules from most basic to least. Each rule has a fixed
    // name that Angular uses in the control's errors; these names are
    // case-sensitive, and the length rules are all lowercase.
    if (control.hasError('required')) {
      return [`Enter your ${field.label.toLowerCase()}.`];
    }
    if (control.hasError('email')) {
      return ['Enter a valid email address'];
    }
    if (control.hasError('minLength')) {
      return ['Use at least 8 characters for your password.'];
    }
    if (control.hasError('maxLength')) {
      return [`Use no more than ${field.maxLength} characters.`];
    }
    if (control.hasError('pattern')) {
      // The password pattern means "missing a letter case or digit". For the
      // other fields the pattern means "only spaces", so ask for a real value.
      return field.name === 'password'
        ? ['Include an uppercase letter, a lowercase letter, and a digit.']
        : [`Enter your ${field.label.toLowerCase()}.`];
    }

    return [];
  }

  // The backend's message for one field, as a list (empty = none).
  protected serverMessages(field: RegistrationField): string[] {
    const message = this.fieldErrors()[field];
    return message ? [message] : [];
  }

  // Removes the backend's message for one field.
  protected clearFieldError(field: RegistrationField): void {
    // An error for the old value no longer applies once the user edits it.
    if (this.fieldErrors()[field]) {
      // `update` builds the new value from the old one. `{ ...errors, [field]: undefined }`
      // copies every entry, then blanks this field's entry.
      this.fieldErrors.update((errors) => ({ ...errors, [field]: undefined }));
    }
  }

  // Runs when the form is submitted. `: void` means it returns nothing.
  protected submit(): void {
    // Ignore the click if a request is running or the account already exists.
    if (this.submitting() || this.registered()) return;

    // Clear messages left from an earlier attempt.
    this.errorMessage.set('');
    this.fieldErrors.set({});

    // If a rule is broken, mark every field as "touched" so the template
    // can show its problems, then stop without sending anything.
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    // Tell the template a request is running.
    this.submitting.set(true);

    // getRawValue() gives all five field values as one object, which has the
    // same shape as RegisterRequest. Nothing is sent until .subscribe(...) below.
    this.auth
      .register(this.form.getRawValue())
      .pipe(
        // Stop listening if the user navigates away while the request is active.
        takeUntilDestroyed(this.destroyRef),
        // However the request ends, allow the button to be used again.
        finalize(() => this.submitting.set(false)),
      )
      // Runs when the server accepts the registration.
      .subscribe({
        // Registration creates the account. The user can sign in next.
        // reset() empties every field, including the password.
        next: () => {
          this.form.reset();
          this.registered.set(true);
        },
        // Runs when registration fails. `unknown` means we must check what it
        // is before using it.
        error: (error: unknown) => {
          // `instanceof ApiError` confirms it is one of ours before we read it.
          if (error instanceof ApiError) {
            // Per-field messages go next to their inputs, and the overall
            // message goes at the top of the form. Both are the interceptor's
            // safe text, not raw server text.
            this.fieldErrors.set(error.fieldErrors);
            this.errorMessage.set(error.message);
            return;
          }

          // Anything else (not an ApiError) gets a generic fallback.
          this.errorMessage.set('Registration could not be completed. Please try again.');
        },
      });
  }
}

/*
 * SUMMARY (read this first)
 * -------------------------
 * File: the Login component (login.ts), next to login.html.
 *
 * This is the sign-in form's logic. It:
 *   1. Builds a form with a username and a password, and validates both.
 *   2. On submit, calls AuthService.login(...). The CSRF header is added by
 *      csrfInterceptor and the token is refreshed by AuthService, so this
 *      component never deals with CSRF.
 *   3. Shows errors INLINE, in this form. AuthService marks the login request
 *      HANDLE_ERROR_INLINE, so the shared banner stays quiet and this component
 *      is responsible for displaying every failure.
 *   4. On success, checks the role the server sent, stores the user in
 *      SessionService, and clears the password field.
 *
 * Three signals hold what the template needs to draw:
 *   submitting       - true while the request runs (disable the button).
 *   errorMessage     - the safe text to show, or '' for none.
 *   signedInUsername - who signed in, after success.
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
// finalize: runs code when a stream ends for ANY reason (success, error, canceled).
import { finalize } from 'rxjs';
// The error class the interceptor throws, used to recognize its errors.
import { ApiError } from '../../../../core/models/api-error.model';
// Talks to the backend's sign-in endpoints.
import { AuthService } from '../../../../core/services/auth.service';
// Keeps the signed-in user for the rest of the app.
import { SessionService } from '../../../../core/services/session.service';
// The shared message component, which this template can use.
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import type { SessionUser } from '../../../../core/models/session-user.model';

// `@Component({...})` tells Angular how this component works.
@Component({
  // The custom HTML tag for this component: <app-login />.
    selector: 'app-login',
  // Marks it as standalone (no module needed). Modern Angular does this by
  // default, so this line is optional.
    standalone: true,
  // The components and directives the template may use. If something is used
  // in login.html but not listed here, Angular reports an error.
    imports: [ReactiveFormsModule, ErrorMessage],
  // The HTML file for this component, in the same folder.
    templateUrl: './login.html',
})
// `export` lets the router (or other files) import this class.
export class Login {
  // The services this component needs, supplied by Angular.
  // `private` keeps them out of the template. `readonly` means the property
  // can't be reassigned.
    private readonly auth = inject(AuthService);
    private readonly session = inject(SessionService);
    private readonly destroyRef = inject(DestroyRef);
  // `.nonNullable` gives a builder whose controls reset to their starting value
  // ('') instead of null, so the form values are always strings.
    private readonly formBuilder = inject(FormBuilder).nonNullable;


  // The template and this class share the same form state.
  // Each entry is [startingValue, [rules]]. `protected` lets the template read
  // it but hides it from other code.
    protected readonly form = this.formBuilder.group({
      username: ['', [Validators.required, Validators.maxLength(50)]],
      password: ['', [Validators.required, Validators.maxLength(128)]],
    });

  // True while the login request is running.
    protected readonly submitting = signal(false);
  // The text to show for a failed sign-in. '' means "no error".
    protected readonly errorMessage= signal('');
  // The username of the person who just signed in ('' until then).
    protected readonly signedInUsername= signal('');

  // Runs when the form is submitted. `: void` means it returns nothing.
    protected submit(): void {
      // Ignore another click while the first request is running.
      if (this.submitting()) return;

      // Clear any error left from an earlier attempt.
      this.errorMessage.set('');

      // If a rule is broken, mark every field as "touched" so the template
      // can show its problems, then stop without sending anything.
      if (this.form.invalid) {
        this.form.markAllAsTouched();
        return;
      }

      // Read both values at once. `{ username, password }` pulls those two
      // fields out of the form's value object (destructuring).
      const { username, password } = this.form.getRawValue();
      // Tell the template a request is running.
      this.submitting.set(true);

      // AuthService sends the login request. The shared interceptor supplies
      // the CSRF header, and AuthService refreshes the token after login.
      // Nothing is sent until .subscribe(...) below.
      this.auth.login(username, password).pipe(
        // Stop listening if the user leaves this page during the request.
        // Inside a method we must pass the DestroyRef we saved earlier.
        takeUntilDestroyed(this.destroyRef),
        // However the request ends, allow the button to be used again.
        finalize(() => this.submitting.set(false)),
      ).subscribe({
        // Runs when the login succeeds. `user` is what the server returned.
        next: (user) => {
          // Pull out the role field.
          const { role } = user;

          // The API returns a string. Check it before storing it in the
          // session, which only accepts the application's known roles.
          // `&&` means "and": this is true only for a role that is none
          // of the three known ones.
          if (role !== 'CUSTOMER' && role !== 'EMPLOYEE' && role !== 'ADMIN') {
            this.errorMessage.set('Your account role could not be recognized.');
            return;
          }

          // `{ ...user, role }` copies every field of `user` into a new
          // object, then sets `role` to the checked value. After the check
          // above, TypeScript knows it is one of the three known roles.
          //console.log(user.userId); //debug
          //this.session.setUser({ ...user, role }); //TODO: is this wrong?
          this.session.loginHelper(user as SessionUser);
          //console.log(this.session.user()); //debug

          // Don't keep the password in the form after signing in.
          this.form.controls.password.reset()
          // Remember who signed in, so the template can show it.
          this.signedInUsername.set(user.username);
        },
        // Runs when the login fails. `unknown` means we must check what it
        // is before using it.
        error: (error: unknown) => {
          // ApiError contains the safe message.
          // `instanceof ApiError` confirms it is one of ours before we read
          // its message. Anything else gets a generic fallback.
          this.errorMessage.set(
            error instanceof ApiError ? error.message : 'Sign-in failed. Please try again.',
          );
        },
      });
    }
}

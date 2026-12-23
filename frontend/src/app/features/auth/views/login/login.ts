import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { ApiError } from '../../../../core/models/api-error.model';
import { AuthService } from '../../../../core/services/auth.service';
import { SessionService } from '../../../../core/services/session.service';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';

import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { APP_ROUTES, ROLE_HOME } from '../../../../core/constants/app-routes';
import { safeReturnUrl } from '../../../../core/guards/return-url';
import { isSessionUser } from '../../../../core/models/session-user.model';

/**
 * Sign-in page.
 *
 * Validates the form in the browser, calls `AuthService.login`, and on success
 * stores the user in `SessionService` and navigates to the right destination.
 * CSRF is handled elsewhere (`csrfInterceptor` and `AuthService`), so this
 * component never touches it.
 *
 * Errors are shown on this page, not in the shared banner: `AuthService` marks
 * the request `HANDLE_ERROR_INLINE`, so every failure must be displayed here.
 */
@Component({
    selector: 'app-login',
    standalone: true,
    imports: [ReactiveFormsModule, ErrorMessage, RouterLink],
    templateUrl: './login.html',
})
export class Login {
    protected readonly registerUrl = APP_ROUTES.register;
    private readonly auth = inject(AuthService);
    private readonly session = inject(SessionService);
    private readonly destroyRef = inject(DestroyRef);
    // `nonNullable` makes controls reset to '' instead of null, so values are always strings.
    private readonly formBuilder = inject(FormBuilder).nonNullable;

    private readonly router = inject(Router);
    // `authGuard` puts the page the visitor asked for in /login?returnUrl=...
    private readonly route = inject(ActivatedRoute);

    /** Maximum lengths match the backend's limits. */
    protected readonly form = this.formBuilder.group({
        username: ['', [Validators.required, Validators.maxLength(50)]],
        password: ['', [Validators.required, Validators.maxLength(128)]],
    });

    /** True while the login request runs. Disables the button and blocks double submits. */
    protected readonly submitting = signal(false);
    /** Text for a failed sign-in, or `''` for none. Always safe, user-facing text. */
    protected readonly errorMessage = signal('');

    /**
     * Handles form submission. Three outcomes:
     * - Invalid input: mark every field as touched so the template shows its
     *   field messages, and return without calling the API. This is why an empty
     *   password produces "Enter your password." with no network request.
     * - Rejected request: show the `ApiError` message in the banner above the form.
     * - Success: store the user, then navigate.
     */
    protected submit(): void {
        if (this.submitting()) return;

        this.errorMessage.set('');

        if (this.form.invalid) {
            this.form.markAllAsTouched();
            return;
        }

        const { username, password } = this.form.getRawValue();
        this.submitting.set(true);

        // Nothing is sent until subscribe() below.
        this.auth
            .login(username, password)
            .pipe(
                // The saved DestroyRef is needed because this runs outside the constructor.
                takeUntilDestroyed(this.destroyRef),
                // Re-enable the button however the request ends.
                finalize(() => this.submitting.set(false)),
            )
            .subscribe({
                next: (user) => {
                    // The server's role must be one the app knows, otherwise
                    // there is no safe home page to send the user to.
                    if (!isSessionUser(user)) {
                        this.errorMessage.set('Your account role could not be recognized.');
                        return;
                    }

                    // Store the user before navigating, so the guards see them as signed in.
                    this.session.loginHelper(user);

                    // Do not keep the password in the form after signing in.
                    this.form.controls.password.reset();

                    // The requested page is checked before navigating to it. `returnUrl`
                    // comes from the query string, which anyone can edit, and it must
                    // also belong to this user's role. Otherwise use the role's home.
                    const requested = this.route.snapshot.queryParamMap.get('returnUrl');
                    const destination = safeReturnUrl(this.router, requested, user.role) ?? ROLE_HOME[user.role];
                    // replaceUrl keeps the login page out of the history, so Back
                    // does not return to the sign-in form.
                    void this.router.navigateByUrl(destination, { replaceUrl: true });
                },
                error: (error: unknown) => {
                    // `ApiError` carries text written by the frontend. Anything
                    // else gets a generic message so raw errors are never shown.
                    this.errorMessage.set(
                        error instanceof ApiError ? error.message : 'Sign-in failed. Please try again.',
                    );
                },
            });
    }
}

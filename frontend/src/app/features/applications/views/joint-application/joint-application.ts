import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { AccountStatusBadge } from '../../../../shared/components/account-status-badge/account-status-badge';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { FormError } from '../../../../shared/components/form-error/form-error';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import type { JointAccountApplicationResponse } from '../../models/account-application.model';
import { AccountApplicationService } from '../../services/account-application.service';
import { SessionService } from '../../../../core/services/session.service';

@Component({
  selector: 'app-joint-application',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AccountStatusBadge,
    ErrorMessage,
    FormError,
    LoadingSpinner,
  ],
  templateUrl: './joint-application.html',
})
export class JointApplication {
  private readonly applications = inject(AccountApplicationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);

  protected readonly routes = APP_ROUTES.customer;
  protected readonly submitting = signal(false);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly serverUsernameErrors = signal<readonly string[]>([]);
  protected readonly result = signal<JointAccountApplicationResponse | null>(null);

  //   required catches empty input. The pattern catches input made entirely
  //   of  whitespace, and the length limit matches Spring's request DTO.
  protected readonly invitedUsername = new FormControl('', {
    nonNullable: true,
    validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(50)],
  });

  protected readonly form = new FormGroup({ invitedUsername: this.invitedUsername });

  protected usernameMessages(): string[] {
    if (this.invitedUsername.hasError('required') || this.invitedUsername.hasError('pattern')) {
      return ["Enter the invited customer's username."];
    }

    //   Angular's error key is lowercase even though the validator is maxLength().
    if (this.invitedUsername.hasError('maxlength')) {
      return ['Use no more than 50 characters.'];
    }

    return [];
  }

  protected clearUsernameError(): void {
    //   A server field message refers to the previous value. Clear it as soon
    //   as the customer starts correcting that value.
    this.serverUsernameErrors.set([]);
  }

  protected submit(): void {
    if (this.submitting() || this.result()) return;

    this.errorMessage.set(null);
    this.clearUsernameError();

    //   Mark the field touched so a blank submit shows validation immediately.
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    const invitedUsername = this.invitedUsername.value.trim();
    // Give immediate feedback for the signed-in user's exact username.
    // Spring still checks the applicant and invitee IDs on the server.
    if (invitedUsername === this.session.user()?.username) {
      this.serverUsernameErrors.set([
        'Enter another customer’s username. You can’t invite yourself.',
      ]);
      return;
    }

    this.submitting.set(true);

    this.applications
      .submitJointApplication({ invitedUsername })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.submitting.set(false)),
      )
      .subscribe({
        next: (response) => this.result.set(response),
        error: (error: unknown) => {
          if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
            const usernameError = error.fieldErrors['invitedUsername'];
            if (usernameError) {
              this.serverUsernameErrors.set([usernameError]);
              return;
            }

            this.errorMessage.set(error.message);
            return;
          }

          //   With a network or server failure, the application may already
          //   exist. Direct the customer to status before they submit again.
          this.errorMessage.set(
            'We could not confirm your application. Check application status before submitting again.',
          );
        },
      });
  }
}

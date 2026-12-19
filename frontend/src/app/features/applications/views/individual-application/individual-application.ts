import { Component, DestroyRef, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { finalize } from "rxjs";
import { APP_ROUTES } from "../../../../core/constants/app-routes";
import { ApiError } from "../../../../core/models/api-error.model";
import { AccountStatusBadge } from "../../../../shared/components/account-status-badge/account-status-badge";
import { ErrorMessage } from "../../../../shared/components/error-message/error-message";
import { LoadingSpinner } from "../../../../shared/components/loading-spinner/loading-spinner";
import type { IndividualAccountApplicationResponse } from "../../models/account-application.model";
import { AccountApplicationService } from "../../services/account-application.service";

@Component({
    selector: 'app-individual-application',
    standalone: true,
    imports: [FormsModule, RouterLink, AccountStatusBadge, ErrorMessage, LoadingSpinner],
    templateUrl: './individual-application.html',
})
export class IndividualApplication {
    private readonly applications = inject(AccountApplicationService);
    private readonly destroyRef = inject(DestroyRef);

    protected readonly routes = APP_ROUTES.customer;
    protected readonly submitting = signal(false);
    protected readonly errorMessage = signal<string | null>(null);
    protected readonly result = signal<IndividualAccountApplicationResponse | null>(null);

    protected submit(): void {
        // Guard the method as well as the button. A second submit event should
        //  do nothing while the request is running or after it succeeds.
        if (this.submitting() || this.result()) return;

        this.errorMessage.set(null);
        this.submitting.set(true);

        // This application has no fields. Spring identifies the applicant from the session
        this.applications
            .submitIndividualApplication()
            .pipe(
                // Stop listening if the customer leaves the view.
                takeUntilDestroyed(this.destroyRef),
                // Clear the loading state on success, failure, or navigation away.
                finalize(() => this.submitting.set(false)),
            )
            .subscribe({
                next: (response) => this.result.set(response),
                error: (error: unknown) => {
                    this.errorMessage.set(
                        error instanceof ApiError && error.status >= 400 && error.status < 500
                            ? error.message
                            : 'We could not confirm your application. Check application status before submitting again.',
                    );
                },
            });
    }
}
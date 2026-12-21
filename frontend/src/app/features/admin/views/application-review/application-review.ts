import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { AccountStatusBadge } from '../../../../shared/components/account-status-badge/account-status-badge';
import { ConfirmationDialog } from '../../../../shared/components/confirmation-dialog/confirmation-dialog';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { EmployeeBankingService } from '../../../employee/services/employee-banking.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, map } from 'rxjs';
import { ApiError } from '../../../../core/models/api-error.model';
import { HttpContext } from '@angular/common/http';
import { HANDLE_ERROR_INLINE } from '../../../../core/interceptors/error.interceptor';
import { CustomerAccountResponse } from '../../../employee/models/customer-account-response.model';

type ReviewAction = 'approve' | 'deny';

interface AcceptedOwner {
  id: number;
  username: string;
}

interface PendingApplication {
  id: number;
  type: 'INDIVIDUAL' | 'JOINT';
  status: 'PENDING';
  acceptedOwners: AcceptedOwner[];
}

interface ReviewRequest {
  application: PendingApplication;
  action: ReviewAction;
}

@Component({
  selector: 'app-application-review',
  standalone: true,
  imports: [AccountStatusBadge, ConfirmationDialog, EmptyState, ErrorMessage, LoadingSpinner],
  templateUrl: './application-review.html',
})
export class ApplicationReview implements OnInit {
  private readonly banking = inject(EmployeeBankingService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly queue = signal<PendingApplication[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly selection = signal<ReviewRequest | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly reviewError = signal<string | null>(null);
  protected readonly successMessage = signal<string | null>(null);

  //   After an uncertain response, require a successful queue refresh before
  //   starting another decision. Spring may already have recorded the first one.
  protected readonly refreshRequired = signal(false);

  ngOnInit(): void {
    this.refreshQueue();
  }

  protected refreshQueue(): void {
    if (this.loading() || this.saving() || this.selection()) return;

    this.loadQueue();
  }

  private loadQueue(): void {
    this.loading.set(true);
    this.loadError.set(null);

    this.banking
      .getCustomers(inlineErrors())
      .pipe(
        map(toPendingQueue),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (queue) => {
          this.queue.set(queue);

          // A fresh queue resolves the refresh requirement after an uncertain write.
          if (this.refreshRequired()) {
            this.reviewError.set(null);
          }
          this.refreshRequired.set(false);
        },
        error: (error: unknown) => {
          this.loadError.set(
            error instanceof ApiError ? error.message : 'Pending applications could not be loaded.',
          );
        },
      });
  }

  protected openConfirmation(application: PendingApplication, action: ReviewAction): void {
    if (this.loading() || this.saving() || this.selection() || this.refreshRequired()) return;
    this.reviewError.set(null);
    this.successMessage.set(null);
    this.selection.set({ application, action });
  }

  protected cancelReview(): void {
  //   Opening or cancelling the dialog never sends a write.
    this.selection.set(null);
  }

  protected confirmReview(): void {
    const selected = this.selection();
    if (!selected || this.saving() || this.loading() || this.refreshRequired()) return;

  //   Lock synchronously. A second event cannot send another POST.
    this.saving.set(true);
    this.selection.set(null);

    const { application, action } = selected;
    const expectedStatus = action === 'approve' ? 'APPROVED' : 'DENIED';
    const context = inlineErrors();
    const request =
      action === 'approve'
        ? this.banking.approveAccount(application.id, context)
        : this.banking.denyAccount(application.id, context);

    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (response) => {
        //   Verify that the response describes this account and this decision
        //   before confirming success to the reviewer.
          if (response?.accountId !== application.id || response.status !== expectedStatus) {
            this.requireRefresh();
            return;
          }

          this.successMessage.set(
            `Application #${application.id} was ${expectedStatus.toLowerCase()}.`,
          );
          this.queue.update((queue) => queue.filter((item) => item.id !== application.id));

        //   Refresh staff customer/account data from the same endpoint that
        //   drives the queue. Opening customer details also triggers a fresh GET.
          this.loadQueue();
        },
        error: (error: unknown) => {
          if (!(error instanceof ApiError) || error.status < 400 || error.status >= 500) {
            this.requireRefresh();
            return;
          }

          if (error.status === 400 && action === 'approve' && application.type === 'JOINT') {
            this.reviewError.set(
              'Approval was refused. Refresh the queue to see whether this application was already reviewed. If it is still listed, check that all owners have accepted.',
            );
            return;
          }

          if([400, 404, 409].includes(error.status)) {
            this.reviewError.set('The decision was refused. Refresh the queue to check the latest state.');
            return;
          }

          this.reviewError.set(error.message);
        },
      });
  }

  private requireRefresh(): void {
    this.refreshRequired.set(true);
    this.reviewError.set(
      'The decision could not be confirmed. Refresh the queue and check the application status before trying again.',
    );
  }
}

function inlineErrors(): HttpContext {
//   The shared interceptor still normalizes errors and handles session empty.
//   The review view displays its own messages next to the queue.
  return new HttpContext().set(HANDLE_ERROR_INLINE, true);
}

function toPendingQueue(rows: CustomerAccountResponse[]): PendingApplication[] {
  if (!Array.isArray(rows)) {
    throw new Error('Unexpected staff customer response.');
  }

  const applications = new Map<number, PendingApplication>();
  const ownersByAccount = new Map<number, Set<number>>();

  for (const row of rows) {
    const { accountId, accountType, status, userId, username } = row;

    if (
      accountId === null ||
      !Number.isSafeInteger(accountId) ||
      accountId <= 0 ||
      status !== 'PENDING' ||
      (accountType !== 'INDIVIDUAL' && accountType !== 'JOINT')
    ) {
      continue;
    }

    let application = applications.get(accountId);
    if (!application) {
      application = { id: accountId, type: accountType, status, acceptedOwners: [] };
      applications.set(accountId, application);
      ownersByAccount.set(accountId, new Set());
    }

  //   A joint account can appear under more than one customer. Show one
  //   application per account and one entry per accepted owner.
    const  ownerIds = ownersByAccount.get(accountId)!;
    if (!ownerIds.has(userId)) {
      ownerIds.add(userId);
      application.acceptedOwners.push({ id: userId, username });
    }
  }

  return  [...applications.values()];
}
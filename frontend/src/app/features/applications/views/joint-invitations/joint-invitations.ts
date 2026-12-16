import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, linkedSignal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { filter, takeUntil } from 'rxjs';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { ApiError } from '../../../../core/models/api-error.model';
import { ConfirmationDialog } from '../../../../shared/components/confirmation-dialog/confirmation-dialog';
import { EmptyState } from '../../../../shared/components/empty-state/empty-state';
import { ErrorMessage } from '../../../../shared/components/error-message/error-message';
import { LoadingSpinner } from '../../../../shared/components/loading-spinner/loading-spinner';
import { SuccessMessage } from '../../../../shared/components/success-message/success-message';
import type { InvitationAction, PendingInvitation } from '../../models/invitation.model';
import { InvitationService } from '../../services/invitation.service';
import { pendingInvitations } from '../../services/pending-invitations';

type DecisionState =
  | { state: 'idle' | 'saving' }
  | { state: 'confirm'; invitation: PendingInvitation; action: InvitationAction }
  | { state: 'success' | 'error'; message: string };

@Component({
  selector: 'app-joint-invitations',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    ConfirmationDialog,
    EmptyState,
    ErrorMessage,
    LoadingSpinner,
    SuccessMessage,
  ],
  templateUrl: './joint-invitations.html',
  styleUrl: './joint-invitations.css',
})
export class JointInvitations {
  private readonly service = inject(InvitationService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly routes = APP_ROUTES;
  protected readonly invitations = pendingInvitations();
  private readonly customerChanges = toObservable(this.invitations.customerId);
  protected readonly decision = linkedSignal<number | undefined, DecisionState>({
    source: this.invitations.customerId,
    computation: () => ({ state: 'idle' }),
  });

  protected ask(invitation: PendingInvitation, action: InvitationAction) {
    if (this.decision().state === 'saving' || this.invitations.request.isLoading()) return;
    this.decision.set({ state: 'confirm', invitation, action });
  }

  protected confirm() {
    const choice = this.decision();
    const userId = this.invitations.customerId();
    if (choice.state !== 'confirm' || userId === undefined) return;
    this.decision.set({ state: 'saving' });
    this.service
      .respond(choice.invitation.accountId, choice.action)
      .pipe(
        takeUntil(this.customerChanges.pipe(filter((id) => id !== userId))),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          if (this.invitations.customerId() !== userId) return;
          if (result.userId !== userId) {
            this.decision.set({
              state: 'error',
              message:
                'We could not verify your session. Refresh your invitations before continuing.',
            });
            return;
          }
          this.decision.set({
            state: 'success',
            message:
              result.ownershipStatus === 'ACCEPTED'
                ? 'Invitation accepted. The joint account still needs approval.'
                : 'Invitation declined.',
          });
          this.invitations.request.reload();
        },
        error: (error: unknown) => {
          if (this.invitations.customerId() !== userId) return;
          const changed =
            error instanceof ApiError && (error.status === 409 || error.status === 404);
          this.decision.set({
            state: 'error',
            message: changed
              ? 'This invitation has changed. Refresh your invitations to check its status.'
              : 'We could not confirm your response. Refresh your invitations before trying again.',
          });
        },
      });
  }

  protected refresh() {
    if (this.decision().state === 'saving') return;
    this.decision.set({ state: 'idle' });
    this.invitations.request.reload();
  }
}

import { Component, computed, input } from '@angular/core';
import type { Account } from '../../models/account.model';

/**
 * Read-only ownership information for one account. Presentation only: it never calls the API.
 *
 * GET /api/accounts/{id} sends no owner list, owner names, or invitation statuses, so this
 * shows only what is certain:
 * - the ownership structure (individual or joint), kept separate from the lifecycle status;
 * - "Accepted" for the signed-in customer, because the backend returns an account only to
 *   owners whose ownership is ACCEPTED;
 * - whether the customer applied for the account or joined it by accepting an invitation.
 * Other owners are never named, counted, or guessed.
 */
@Component({
  selector: 'app-account-ownership',
  standalone: true,
  templateUrl: './account-ownership.html',
  styleUrl: './account-ownership.css',
})
export class AccountOwnershipInfo {
  readonly account = input.required<Account>();
  /** The signed-in customer's user ID, or null when it is not known. */
  readonly currentUserId = input<number | null>(null);

  protected readonly isJoint = computed(() => this.account().type === 'JOINT');

  protected readonly howYouJoined = computed(() => {
    const userId = this.currentUserId();
    if (userId === null) {
      return null;
    }
    if (this.account().ownership.appliedByUserId === userId) {
      return 'You applied for this account.';
    }
    return this.isJoint() ? 'You joined this account by accepting an invitation.' : null;
  });
}
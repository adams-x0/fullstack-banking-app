/**
 * Ownership information the backend currently sends for an account.
 *
 * AccountResponseDTO has no list of owners or owner names: only who applied
 * for the account and who reviewed it, as user IDs. Add fields here only when
 * the backend starts sending them.
 */
export interface AccountOwnership {
  /** User ID of the customer who applied for the account. */
  appliedByUserId: number;
  /** User ID of the employee who reviewed it; null while pending. */
  reviewedByUserId: number | null;
}
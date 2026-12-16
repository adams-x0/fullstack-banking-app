/**
 * One account exactly as GET /api/accounts and GET /api/accounts/{id} send it
 * (backend: controller/dto/AccountResponseDTO.java).
 *
 * accountType and status are plain strings on purpose: they come from the
 * server and must be checked before they are trusted. Use toAccount() in
 * account.model.ts to turn this into the model the app uses.
 */
export interface AccountResponse {
  accountId: number;
  accountType: string;
  /** BigDecimal on the server, a JSON number here, e.g. 125.5 for $125.50. */
  balance: number | null;
  status: string;
  /** ISO 8601 date-time, e.g. "2026-12-01T10:00:00Z". */
  appliedAt: string;
  /** null while the application is pending. */
  reviewedAt: string | null;
  /** User ID of the customer who applied. */
  appliedBy: number;
  /** User ID of the employee who reviewed it; null while pending. */
  reviewedBy: number | null;
}
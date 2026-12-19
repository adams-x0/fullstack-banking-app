/*
 * Request bodies for the Spring Boot money endpoints.
 *
 * Backend: controller/dto/BankAccountTransactionDTO.java, read by TransactionController.
 * The DTO has three fields: amount, sourceAccountId and destinationAccountId.
 * Deposit and withdraw read only `amount` (the account ID is in the URL);
 * transfer reads all three. The user performing the operation is never sent:
 * the server takes it from the session.
 *
 * The responses are AccountResponseDTO, the same shape as GET /api/accounts/{id},
 * so they reuse AccountResponse and toAccount() from the accounts feature.
 */

/** Body of POST /api/accounts/{id}/deposit and POST /api/accounts/{id}/withdraw. */
export interface AmountRequest {
  /** Dollars as a JSON number with at most two decimals, e.g. 125.5 for $125.50. Built by toApiAmount(). */
  amount: number;
}

/** Body of POST /api/accounts/transfer. */
export interface TransferRequest {
  sourceAccountId: number;
  destinationAccountId: number;
  /** Dollars, as in AmountRequest. */
  amount: number;
}

/** What a deposit or withdraw page passes to TransactionService. */
export interface AmountInput {
  /** The account ID as the app keeps it: text, e.g. "1001". */
  accountId: string;
  /** Whole cents (12550 = $125.50), e.g. from parseAmount(). */
  amountCents: number;
}

/** What a transfer page passes to TransactionService. */
export interface TransferInput {
  /** The account the money leaves. The customer must own it. */
  sourceAccountId: string;
  /** The account the money goes to. It may belong to someone else. */
  destinationAccountId: string;
  /** Whole cents. */
  amountCents: number;
}

/** Optional settings for a TransactionService call. */
export interface TransactionOptions {
  /**
   * true when the page shows the error itself: the shared error banner stays hidden.
   * The call still fails with an ApiError either way.
   */
  handleErrorInline?: boolean;
}

/** A check that either passes with a value or fails with a message that is safe to show. */
export type Validation<T> = { valid: true; value: T } | { valid: false; message: string };

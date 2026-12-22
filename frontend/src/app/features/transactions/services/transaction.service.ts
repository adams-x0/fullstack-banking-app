import { Injectable } from '@angular/core';
import { TransactionClient } from './transaction-client';

/** The customer endpoints. Admins use AdminTransactionService, which this service never calls. */
const CUSTOMER_ACCOUNTS_URL = '/api/accounts';

/**
 * Sends the signed-in customer's deposits, withdrawals and transfers to Spring Boot:
 * POST /api/accounts/{id}/deposit, /api/accounts/{id}/withdraw and /api/accounts/transfer.
 *
 * The backend allows only accounts the customer owns with accepted ownership, and decides
 * status, funds and limits. See TransactionClient for the shared rules (checks first,
 * sends once, never retries).
 */
@Injectable({ providedIn: 'root' })
export class TransactionService extends TransactionClient {
  protected readonly accountsUrl = CUSTOMER_ACCOUNTS_URL;
}

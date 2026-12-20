/**
 * One row from the staff customer lookup. A customer with several accounts
 * can appear in several rows. Group by userId when building the customer view.
 */
export interface CustomerAccountResponse {
    userId: number;
    username: string;
    firstName: string;
    lastName: string;
    email: string;
    role: string;

    // The query keeps customers who have no accepted ownerships.
    // Their customer information is present and their account fields are null.
    accountId: number | null;
    accountType: string | null;
    balance: number | null;
    status: string | null;
}
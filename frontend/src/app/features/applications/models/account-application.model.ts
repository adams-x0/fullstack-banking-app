import type { AccountStatus } from "../../accounts/models/account-status.model";
import type { AccountType } from "../../accounts/models/account-type.model";

/** The only input Spring needs for a joint application */
export interface JointAccountApplicationRequest {
    invitedUsername: string;
}

/** Fields shared by Spring's individual and joint application response DTOs */
interface ApplicationResponse {
    accountId: number;
    accountType: AccountType;
    status: AccountStatus;
    /** The server returns a dollar amount, such as 0.00 for a new application. */
    balance: number;
    applicantId: number;
    /** The application timestamp is an ISO date-time string in the JSON response. */
    appliedAt: string;
}

/** The applicant's ownership is accepted when the individual application is created. */
export interface IndividualAccountApplicationResponse extends ApplicationResponse {
    accountType: 'INDIVIDUAL';
    ownershipStatus: 'ACCEPTED';
}

/** The account's review status and each customer's ownership status are separate. */
export interface JointAccountApplicationResponse extends ApplicationResponse {
    accountType: 'JOINT';
    invitedUserId: number;
    applicantOwnershipStatus: 'ACCEPTED';
    invitedOwnershipStatus: 'INVITED';
}
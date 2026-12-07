# Project Progress

Updated: December 7, 2026

This document records completed banking API work and the latest verified
checkpoints. The implementation and presentation collection have been merged
into `main`. See the [README](../README.md) for setup, API routes, and demo instructions.

## Team Responsibilities

| Contributor | Primary responsibilities |
| --- | --- |
| Adam | Registration, authentication, individual and joint account applications, customer account viewing, and shared customer/admin money operations |
| Juan | Employee customer/account viewing, approval and denial, and admin account operations |

Integration work connected these features to the shared entities, authentication,
permissions, validation, and tests. Responsibilities describe the collaboration;
Git history records individual changes.

## Completed Implementation

### Registration and Authentication

- Customer registration with username uniqueness, required-field, email, length,
  and password-policy validation.
- PBKDF2 password hashing and Have I Been Pwned password checking. Registration
  returns `503 PASSWORD_CHECK_UNAVAILABLE` when the external check is unavailable.
- New registrations receive the `CUSTOMER` role. Response DTOs exclude credentials.
- Session login, current-user lookup, logout, session ID rotation, and CSRF tokens.
- Role restrictions for customer, employee, and admin endpoints, with structured
  validation, authentication, authorization, and service error responses.

### Account Applications and Joint Invitations

- Individual applications create a pending account with zero balance and an
  accepted ownership record for the applicant.
- Joint applications create a separate pending account: the applicant is accepted
  and the invited customer starts with `INVITED` ownership status.
- Customers can view their pending invitations and accept or decline them.
- Invitation responses verify the authenticated customer, account state, and
  invitation state. Repeated responses and unauthorized changes are rejected.
- Account and ownership locking coordinates invitation responses with review.
- Joint approval requires all required owners to accept. Denial does not require
  invitation acceptance.

### Account Viewing, Review, and Cancellation

- Customers can list and view accounts they own through accepted ownerships.
  Inaccessible account details return not found.
- Employees and admins can view customer personal information, account details,
  and balances through the shared ownership mappings.
- Employees and admins can approve or deny pending applications. Review records
  include the authenticated reviewer and timestamp.
- Admins can list and view all accounts, including accounts in different states.
- Admin cancellation checks account state and requires zero balance. Cancellation
  records its actor and timestamp while preserving original review details.

### Deposits, Withdrawals, and Transfers

- Customer and admin endpoints use one shared `TransactionService`.
- Customers must have accepted ownership of the account they deposit into or
  withdraw from, and of the source account for a transfer. Admins can operate on
  accounts without owning them.
- Money operations require approved accounts and validate positive amounts,
  decimal precision, balance limits, sufficient funds, and distinct transfer accounts.
- Transfers lock accounts in a consistent order. Balance updates and transaction
  records run in the same database transaction.
- Service tests cover customer/admin access, successful operations, validation,
  and rejected operations.

### Persistence and Architecture

- Controller, service, and repository layers use Spring Boot and Spring Data JPA.
- `BankUserEntity`, `AccountEntity`, `AccountOwnerEntity`, and
  `BankTransactionEntity` provide the shared persistence model.
- Account ownership uses a composite account/user ID, status, and response dates.
- DTOs keep HTTP responses separate from bidirectional JPA entity relationships.
- [database/schema.sql](../database/schema.sql) defines tables and constraints.
- PostgreSQL/AWS RDS connection settings use environment variables. Hibernate
  validates the schema; table creation is an explicit setup step.

## Verified Checkpoints

The following results were recorded on December 4, 2026. They are historical
validation results, not a new test run performed for this documentation update.

| Check | Recorded result |
| --- | --- |
| Maven test suite | 470 tests; 0 failures, 0 errors, 0 skipped; BUILD SUCCESS |
| JaCoCo service line coverage | 99.77% (441 covered, 1 missed) |
| JaCoCo service branch coverage | 100% (168 covered, 0 missed) |
| Postman presentation run | 182 assertions passed; 0 failed, 0 skipped, 0 errors |

Service line coverage exceeds the project's 80% target. The JaCoCo report is
scoped to the service package; it does not represent whole-application coverage.
The build generates the report but does not enforce an automatic coverage threshold.

To repeat verification from the repository root:

```powershell
.\mvnw.cmd clean verify
Start-Process '.\target\site\jacoco\index.html'
```

Unit tests do not establish real database concurrency or rollback behavior by
themselves. Those require separate database integration checks.

## Postman Presentation

The [PRESENT collection](../postman/PRESENT.postman_collection.json) organizes the demo into:

1. Registration and duplicate-username rejection.
2. Customer login and individual/joint account applications.
3. Joint invitation viewing and acceptance.
4. Employee customer viewing and application review.
5. Customer deposits, withdrawals, and transfers.
6. Invalid amounts, insufficient funds, ownership, role, and CSRF checks.
7. Admin account viewing, review, money operations, and cancellation.
8. Logout and confirmation that the session ended.

Scripts capture IDs and CSRF tokens and check response status and expected data.
Session setup switches users for the relevant role demonstrations. The completed
run verifies the collection's configured assertions, rather than every possible
API behavior.

For another complete run, use fresh customer usernames and the matching demo
environment. Ensure employee/admin users exist, clear stale session state, and
let the collection capture new account IDs. Repeating money requests changes
balances, so fixed balance expectations require the intended request order.

## Remaining Checks and Optional Work

The required feature implementation and recorded automated/API checkpoints are
complete. Remaining verification and optional improvements are:

- Exercise concurrent withdrawals/transfers, competing registrations, and rollback
  behavior against PostgreSQL with dedicated integration checks.
- Repeat Maven and Postman verification after subsequent application changes.
- Confirm RDS connectivity, demo users, and external password-check availability
  before presenting on another machine or environment.
- Optional: add a reusable SQL sample-data script.
- Optional stretch goal: create a stored procedure and invoke it from the application.
  This is not implemented and is not a mandatory project requirement.

## Documentation

- README updated with features, setup, permissions, API routes, test commands,
  coverage results, and presentation instructions.
- This progress tracker replaces the November 30 checkpoint, which only covered
  early registration and session work and no longer reflected the merged project.

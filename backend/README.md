# Spring Boot Banking App

A REST API that simulates banking for customers, employees, and administrators. Built as a paired project using Spring Boot, Spring Security, Spring Data JPA, and PostgreSQL on AWS RDS.

## Features and roles

| Role | Capabilities |
| --- | --- |
| Customer | Register, log in/out, apply for individual or joint accounts, accept/decline joint invitations, view owned accounts, and deposit, withdraw, or transfer money |
| Employee | View customer personal information, accounts, and balances; approve or deny pending applications |
| Admin | View all accounts, approve or deny pending applications, perform money operations without an ownership requirement, and cancel eligible accounts |

### Business rules

- Public registration creates a `CUSTOMER`; clients cannot choose a privileged role.
- Applications start as `PENDING` with a zero balance.
- Joint applications create an accepted ownership record for the applicant and an invitation for the second customer. Accepting an invitation does not approve the account.
- Joint approval requires all owners to have accepted. Denial does not require acceptance.
- Money operations require `APPROVED` accounts, positive amounts, no fractional cents, and sufficient funds. Account balances cannot exceed `9999999999999.99`.
- Customers need accepted ownership of the account they deposit into or withdraw from. Transfers require ownership of the source, but not the recipient account.
- Admins bypass ownership requirements, but still follow amount, balance, and account-state rules.
- Cancellation requires a zero balance and a `PENDING` or `APPROVED` account. Original review details are preserved.

## Technology and architecture

- Java 17 and Spring Boot 4.2.0
- Spring MVC, Spring Security, Bean Validation
- Spring Data JPA / Hibernate and PostgreSQL
- Maven Wrapper, Lombok, JUnit 5, Mockito, and JaCoCo
- Postman for HTTP API verification and presentation

```text
HTTP request -> Controller -> Service -> Repository -> PostgreSQL
                    |           |
                 DTOs       Business rules,
                            authorization,
                            transactions
```

Controllers expose HTTP endpoints and return DTOs. Services enforce business rules. Repositories access JPA entities. Response DTOs prevent entity relationships from being serialized recursively and exclude password hashes.

`TransactionService` is shared by customer and admin money-operation endpoints. Operations use database transactions and pessimistic account locks; transfers acquire account locks in ascending ID order.

```text
database/schema.sql       Table definitions, constraints, and indexes
src/main/java/.../
  config/                 Security, authentication, and password configuration
  controller/             REST endpoints and request/response DTOs
  service/                Business logic
  repository/             Persistence interfaces and entities
  security/               Authenticated principal and password-breach checker
  exception/              Application exceptions and API error handlers
src/main/resources/       Application configuration
src/test/java/            Automated tests
postman/                  Exported API collections
docs/                     Development progress notes
```

## Local setup

### Prerequisites

- JDK 17
- Git
- An accessible PostgreSQL database; the project deployment uses AWS RDS
- Postman for the demonstration
- Internet access for Maven dependencies and the password-breach check during registration

The Maven Wrapper is included; a separate Maven installation is not required.

### 1. Clone the repository

```powershell
git clone https://github.com/adams-x0/spring-boot-banking.git
cd spring-boot-banking
```

### 2. Choose a PostgreSQL database and schema

For the shared team setup, use the team's existing AWS RDS PostgreSQL database (`postgres`) and its `capstone_project` schema. The tables are already set up. Continue to step 3 with your team database connection details. The database login needs access to the schema and its tables, and your machine needs network access to RDS.

For a separate local database or a new environment, connect to the intended PostgreSQL database using DBeaver, pgAdmin, or psql. Use an empty schema. To initialize the default `capstone_project` schema, open [database/schema.sql](database/schema.sql) and add these lines immediately after the existing `begin;` in your SQL editor before executing the whole script once:

```sql
CREATE SCHEMA IF NOT EXISTS capstone_project;
SET LOCAL search_path TO capstone_project;
```

The script creates `bank_users`, `accounts`, `account_owners`, and `bank_transactions`. Spring Boot validates those tables at startup. If you initialized a different schema, set `DB_SCHEMA` to its name before starting the app.

### 3. Configure environment variables

Set these in the terminal that will launch the application, or in the IDE run configuration:

| Variable | Purpose |
| --- | --- |
| `DB_URL` | JDBC URL, such as `jdbc:postgresql://<rds-endpoint>:5432/<database-name>` |
| `DB_USER` | Database username; defaults to `postgres` |
| `DB_PASSWORD` | Database password |
| `DB_SCHEMA` | Optional Hibernate schema. Defaults to `capstone_project`. Set it to `public` or another schema for a separate local database. |
| `DB_POOL_MAX_SIZE` | Optional connection-pool maximum; defaults to `10` |
| `DB_POOL_MIN_IDLE` | Optional minimum idle connections; defaults to `5` |

PowerShell example with placeholders:

```powershell
$env:DB_URL = 'jdbc:postgresql://<rds-endpoint>:5432/<database-name>'
$env:DB_USER = '<database-user>'
$env:DB_PASSWORD = '<database-password>'
```

Use your actual values locally. Do not commit credentials or populated environment exports. A `.env` file alone is not loaded by the application configuration.

### 4. Start the application

```powershell
.\mvnw.cmd clean "-Dmaven.compiler.proc=full" spring-boot:run
```

If compilation reports missing methods such as getUserId() or setStatus(), check the JDK Maven is using with .\mvnw.cmd -version. JDK 23 and newer disable automatic annotation processor discovery by default. The command above enables Lombok annotation processing and was verified with JDK 27. Keep your existing DB_URL, DB_USER, and DB_PASSWORD when retrying.

Default base URL: `http://localhost:8080`.

On macOS/Linux, use `./mvnw` instead of `.\mvnw.cmd`.

## Authentication and security

Authentication uses an HTTP session (`JSESSIONID`), not a bearer token.

1. `GET /api/auth/csrf` and save the returned token.
2. `POST /api/auth/login` with username/password JSON and `X-CSRF-TOKEN`.
3. Preserve the session cookie and request a fresh CSRF token after successful login.
4. Include that token on subsequent state-changing requests.
5. `POST /api/auth/logout` ends the session.

Registration is the only configured CSRF exception. Passwords are hashed using PBKDF2. Registration checks passwords against the Have I Been Pwned range API; if the check is unavailable, registration returns `503 PASSWORD_CHECK_UNAVAILABLE` rather than proceeding unchecked.

Demo employee/admin users must already exist with the appropriate roles. Public registration never creates those roles. For a controlled demo database, register users normally to obtain compatible password hashes, then assign their staff roles through authorized database administration. Keep those credentials local.

## API overview

Paths below are relative to the base URL. `{id}` represents an account ID.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Register a customer |
| GET | `/api/auth/csrf` | Obtain CSRF token |
| POST | `/api/auth/login` | Start authenticated session |
| GET | `/api/auth/me` | View current session identity |
| POST | `/api/auth/logout` | End session |
| POST | `/api/accounts/applications/individual` | Apply for individual account; no request body |
| POST | `/api/accounts/applications/joint` | Apply with an `invitedUsername` |
| GET | `/api/accounts/invitations` | View current customer's pending invitations |
| POST | `/api/accounts/invitations/{id}/accept` | Accept invitation |
| POST | `/api/accounts/invitations/{id}/decline` | Decline invitation |
| GET | `/api/accounts` | View accepted-owned accounts |
| GET | `/api/accounts/{id}` | View one accepted-owned account |
| POST | `/api/accounts/{id}/deposit` | Customer deposit |
| POST | `/api/accounts/{id}/withdraw` | Customer withdrawal |
| POST | `/api/accounts/transfer` | Customer transfer |
| GET | `/api/v1/bank/customers` | Employee/admin customer information |
| GET | `/api/v1/bank/accounts` | Admin view of all accounts |
| GET | `/api/v1/bank/accounts/{id}` | Admin view of one account |
| POST | `/api/v1/bank/accounts/{id}/approve` | Employee/admin approval |
| POST | `/api/v1/bank/accounts/{id}/deny` | Employee/admin denial |
| POST | `/api/v1/bank/accounts/{id}/cancel` | Admin cancellation |
| POST | `/api/v1/bank/accounts/{id}/deposit` | Admin deposit |
| POST | `/api/v1/bank/accounts/{id}/withdraw` | Admin withdrawal |
| POST | `/api/v1/bank/accounts/transfer` | Admin transfer |

Deposit and withdrawal bodies contain `amount`. Transfers contain `sourceAccountId`, `destinationAccountId`, and `amount`.

Application error responses use `code`, `message`, and `fieldErrors`. Examples include `VALIDATION_FAILED`, `USERNAME_TAKEN`, `INVALID_CREDENTIALS`, `ACCESS_DENIED`, and `RESOURCE_NOT_FOUND`. Customer account access returns `404` for missing or inaccessible accounts.

## Tests and coverage

Run tests:

```powershell
.\mvnw.cmd clean test
```

Run tests and generate the service-layer JaCoCo report:

```powershell
.\mvnw.cmd clean verify
Start-Process '.\target\site\jacoco\index.html'
```

Database environment variables and a reachable initialized database are needed for the application context test. Most business-rule tests mock repositories.

### Recorded validation — December 4, 2026

| Check | Result |
| --- | --- |
| JUnit suite | 470 tests; zero failures, errors, or skipped tests |
| Service line coverage | 99.77% |
| Service branch coverage | 100% |
| Postman presentation run | 182 assertions passed; zero failures or errors |

Coverage is scoped to the `service` package and exceeds the project's 80% target. JaCoCo currently reports coverage but does not enforce a minimum build threshold. These figures describe the recorded run; rerun verification after changes. Mock-based tests do not establish real database rollback or concurrent-request behavior.

## Postman presentation

Import [PRESENT.postman_collection.json](postman/PRESENT.postman_collection.json). The [original Banking API collection](postman/Banking%20API.postman_collection.json) contains earlier manual checks.

Create and select a local environment with:

- `baseUrl`: `http://localhost:8080`
- `customerAUsername`, `customerBUsername`: fresh demo usernames
- `password`: demo customer password; inspect staff login bodies and supply the credential variables they reference
- `employeeUsername`, `adminUsername`: existing staff users
- `csrf`, `customerAId`, `customerBId`, `individualAccountId`, `jointAccountId`, `customerBAccountId`, `denialAccountId`, `cancellationAccountId`: populated by scripts

If staff passwords differ from the customer password, use separate local `employeePassword` and `adminPassword` variables in the corresponding login bodies.

Run the folders in order:

1. Registration
2. Customer Applications
3. Joint Invitation
4. Employee Review
5. Customer Transactions
6. Validation and Permissions
7. Admin Operations
8. Logout

Session folders switch to the actor needed for each stage. Collection scripts attach CSRF headers and assert expected responses. Request-level **Before request** scripts configure the expected status, response fields, and IDs to capture.

Before a fresh full rehearsal, clear API-host cookies, use fresh customer usernames, and clear captured IDs from the previous run. Stop on the first failed assertion. Successful deposits and transfers change real database balances, so repeating individual requests will affect later balance assertions.

The presentation demonstrates an individual balance of `125.00` and a joint balance of `25.00` after customer operations, then `130.00` and `35.00` after admin operations. Separate accounts demonstrate denial and zero-balance cancellation.

## Development notes

See [Project Progress](docs/PROGRESS.md) for historical checkpoints and team coordination. Those notes may describe earlier implementation stages.

The stored-procedure requirement is an optional stretch goal and is not implemented in the current schema/application.


### Postman demo credentials

Set the numbered localDemoCredential variables in your local Postman environment before running requests that use them. Use only test account credentials.

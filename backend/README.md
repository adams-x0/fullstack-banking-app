# Arcstone Bank API

A REST API that simulates banking for customers, employees, and administrators. This local release uses Spring Boot, Spring Security, Spring Data JPA and PostgreSQL. See the [full-stack guide](../README.md).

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

Use Git, a JDK (Java 17 target, JDK 21 verified), PowerShell and a local PostgreSQL server with `createdb` and `psql` on PATH. Maven Wrapper is included. Internet access is needed for dependencies and registration. Postman is optional.

### 1. Open the backend

```powershell
git clone https://github.com/adams-x0/fullstack-banking-app.git
Set-Location fullstack-banking-app/backend
```

If already cloned, start in `backend`. Use a new local database. The schema script creates tables and indexes once. Hibernate validates them on startup. There is no automatic schema creation.

### 2. Initialize an isolated database

In a new PowerShell terminal without inherited Spring datasource overrides, use a local role that can create a database. These commands target a PostgreSQL server listening on loopback. Choose a fresh database name for each independent test or demo environment. For an existing initialized local database, skip creation and schema import.

```powershell
$db = 'arcstone_demo'
$env:DB_USER = Read-Host 'Local PostgreSQL role'
$env:DB_SCHEMA = 'public'
$env:DB_URL = "jdbc:postgresql://127.0.0.1:5432/$db"
$env:DB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Local database password' -AsSecureString)).Password
createdb -h 127.0.0.1 -p 5432 -U $env:DB_USER $db
if ($LASTEXITCODE) { throw 'Database creation failed. Check the role and database name.' }
psql -h 127.0.0.1 -p 5432 -U $env:DB_USER -d $db -v ON_ERROR_STOP=1 -f database/schema.sql
if ($LASTEXITCODE) { throw 'Schema initialization failed.' }
```

The PostgreSQL utilities may prompt for the role password separately. Keep the terminal open for Maven. Close it when finished. Never commit local values, cookies or populated Postman environments. A standalone `.env` file is not automatically loaded.

### 3. Configuration reference

| Variable | Purpose |
| --- | --- |
| `DB_URL` | JDBC URL for the selected PostgreSQL database |
| `DB_USER`, `DB_PASSWORD` | Application database login. The user defaults to `postgres` |
| `DB_SCHEMA` | Defaults to `capstone_project`. Use `public` for the local setup above |
| `DB_POOL_MAX_SIZE`, `DB_POOL_MIN_IDLE` | HikariCP pool limits, defaulting to 10 and 5 respectively |

**Persistence.** `bank_users` holds identities and roles. `accounts` records applicant, status, balance and review details. `account_owners` links users and accounts with a composite key and ownership status. `bank_transactions` references the acting user and source or destination accounts according to operation. Monetary values use decimal arithmetic. See [constraints and indexes](database/schema.sql).

### 4. Start the application

```powershell
.\mvnw.cmd clean "-Dmaven.compiler.proc=full" spring-boot:run
```

If compilation reports missing methods such as getUserId() or setStatus(), check the JDK Maven is using with .\mvnw.cmd -version. JDK 23 and newer disable automatic annotation processor discovery by default. The command above enables Lombok annotation processing and was verified with JDK 27. Keep your existing DB_URL, DB_USER, and DB_PASSWORD when retrying.

Default base URL: `http://localhost:8080`.

On macOS/Linux, use `./mvnw` instead of `.\mvnw.cmd`.

## Authentication and security

Authentication uses an HTTP session (`JSESSIONID`).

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

Registration accepts `username`, `firstName`, `lastName`, `email` and `password`. Login accepts `username` and `password` and returns `userId`, `username` and `role`. Supply account IDs in the path for invitation decisions, approval, denial and cancellation, with no request body. There is no customer-detail write endpoint.

Deposit and withdrawal send `{"amount":10.00}`. A transfer sends `{"sourceAccountId":1,"destinationAccountId":2,"amount":2.50}` using real account IDs. Spring derives the actor from the session. Financial responses contain the updated account, including `accountId`, `accountType`, `status` and `balance`. Transfer returns the source only. The two transaction prefixes share a controller and service. Spring restricts the bank transaction prefix to administrators and the service allows customers with accepted ownership or administrators on the shared operations.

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

### Local release verification

On December 22, 2026, `mvn clean verify` passed 483 tests with zero failures, errors or skips against isolated PostgreSQL. See the [regression checklist](../docs/release.md). The earlier coverage and Postman figures below are historical.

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

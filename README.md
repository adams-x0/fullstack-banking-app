# Arcstone Bank

Arcstone Bank is a local training application that simulates banking with individual and joint accounts. A customer applies, an employee reviews the application, and an administrator can manage accounts across customers. No real payment network is connected.

| Role | Supported workflows |
| --- | --- |
| Customer | Register, track applications, accept or decline invitations, inspect balances, deposit, withdraw and transfer |
| Employee | Search customers, inspect account information, approve or deny applications |
| Administrator | Use staff workflows, inspect all accounts, cancel eligible zero-balance accounts and perform financial operations |

## Demo and project status

The [Arcstone Bank HTTPS demo](https://18.191.18.36/login) serves Angular through Nginx on EC2 and forwards /api requests to Spring Boot. Use approved demo accounts. The URL uses the current EC2 public IP and may change if the instance is stopped and started.

- [Progress tracker](docs/progress.md) for verified work and remaining Jira items.
- [Jenkins guide](docs/jenkins-review.md) for CI, packaging, deployment, and rollback.
- [EC2 backend runbook](backend/docs/EC2-DEPLOYMENT.md) for operating the backend.

## Run locally

Use Git, PowerShell, a JDK (17 target, 21 tested), PostgreSQL with its command-line tools (18 tested), and Node.js 26 with npm. The Maven wrapper is included. Dependency downloads and registration's password breach check need internet access.

1. Clone [the full repository](https://github.com/adams-x0/fullstack-banking-app) and open its root.
2. Follow [backend setup](backend/README.md#local-setup) to initialize a **new local database** and set `DB_URL`, `DB_USER`, `DB_PASSWORD` and `DB_SCHEMA` in the backend terminal. Keep all credentials local.
3. Start each process in its own terminal. Stay in `backend` after database setup. Open the second terminal at the repository root.

**Terminal 1** (with database settings)

```powershell
.\mvnw.cmd spring-boot:run
```

**Terminal 2**

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd start
```

Open [registration](http://localhost:4200/register) and create a test customer. Angular forwards relative `/api/**` requests to Spring Boot on port 8080. Only a database administrator should prepare the two staff identities in the [demo checklist](docs/demo.md). Use separate browser profiles for simultaneous roles.

## How a request travels

```text
Angular 22 standalone views -> feature service -> HTTP interceptors
    -> /api through the development proxy -> Spring Security
    -> Spring Boot 4.2 MVC controller -> service -> JPA -> PostgreSQL
```

The browser sends a session cookie. Spring verifies the user, role and account permissions. A CSRF token accompanies protected writes. A transfer locks both accounts and records the ledger entry in the same database transaction. The UI requests confirmation and never automatically resubmits a financial write.

## Verify and present

| Task | Where to start |
| --- | --- |
| Production bundle and Vitest | In `frontend`, run `npm.cmd run build` and `npm.cmd test -- --watch=false` |
| JUnit and JaCoCo | In `backend`, use a separately initialized test database and run `.\mvnw.cmd clean verify` |
| Frontend structure and navigation | [Frontend](frontend/README.md) and [architecture](frontend/docs/architecture.md) |
| API methods, permissions and request fields | [Backend contracts](backend/README.md#api-overview) |
| Verification and limits | [Release checklist](docs/release.md) and [BANK-58 evidence](frontend/docs/bank-58-integration-review.md) |
| Team demonstration | [PDF slides](docs/presentation.pdf), [interactive presentation](docs/presentation.html) and [run of show](docs/demo.md) |

## Contributions

These examples follow the Git history and [integration record](frontend/docs/bank-58-integration-review.md). Several workflows have multiple contributors.

- **Kaveh** integrated customer dashboard, invitations and status tracking, completed the missing transfer view, and verified cross-tab session handling and the combined release.
- **Adams** contributed authentication, HTTP error handling, application submissions, staff customer views and application review. He implemented cross-tab session verification to keep account data aligned with the active user ([BANK-70](https://akhavankaveh.atlassian.net/browse/BANK-70)), containerized and deployed the Spring Boot backend to EC2 and wrote the deployment runbook ([BANK-71](https://akhavankaveh.atlassian.net/browse/BANK-71)), and verified the Jenkins build and test pipeline and implemented approval-gated EC2 backend and HTTPS frontend rollback drills ([BANK-72](https://akhavankaveh.atlassian.net/browse/BANK-72)).
- **Binyam** contributed account views and eligibility, transaction services, customer deposits and withdrawals, and administrator account and financial workflows.
- **Alexander** contributed administrator dashboard, profile, summary, customer directory integration and administrator service work. The final integration shares the staff views and validated clients.

## Scope

Arcstone Bank is a training simulation with local and EC2 demo deployments. Registration depends on an external password check. Customer transaction history and public staff enrollment are outside the demo scope. Review the [limitations](docs/release.md#limits-and-handoff) before presenting.

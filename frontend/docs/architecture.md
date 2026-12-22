# Angular project architecture

The Arcstone Bank frontend uses a feature-based Angular structure. Each feature owns its views, business logic, and Spring Boot API integration. Application-wide infrastructure lives in `core`, reusable presentation and utilities live in `shared`, and application shells live in `layouts`.

## Directory structure

```text
frontend/
├── docs/
│   └── architecture.md
└── src/
    ├── app/
    │   ├── app.ts
    │   ├── app.html
    │   ├── app.css
    │   ├── app.spec.ts
    │   ├── app.config.ts
    │   ├── app.routes.ts
    │   ├── core/
    │   │   ├── guards/
    │   │   ├── interceptors/
    │   │   ├── services/
    │   │   ├── models/
    │   │   └── constants/
    │   ├── shared/
    │   │   ├── components/
    │   │   ├── directives/
    │   │   ├── pipes/
    │   │   ├── validators/
    │   │   └── utils/
    │   ├── layouts/
    │   │   ├── public-layout/
    │   │   └── dashboard-layout/
    │   └── features/
    │       ├── auth/
    │       ├── customer/
    │       ├── accounts/
    │       ├── applications/
    │       ├── transactions/
    │       ├── employee/
    │       ├── admin/
    │       └── errors/
    ├── environments/
    ├── index.html
    ├── main.ts
    └── styles.css
```

Empty directories use `.gitkeep` so Git can track the structure. Remove the marker when adding the first tracked implementation file to its directory. Create optional feature subdirectories as work requires them.

## Directory responsibilities

| Directory | Responsibility |
| --- | --- |
| `core/guards` | Application-wide route access checks based on session identity or permissions. |
| `core/interceptors` | Cross-cutting HTTP behavior such as attaching CSRF headers to eligible API requests. |
| `core/services` | Application-wide services such as session state and current-user lookup. |
| `core/models` | Contracts used by application infrastructure or across multiple features, such as session identity and API error shape. |
| `core/constants` | Application-wide constants such as branding, breakpoints, app routes, and the role-based navigation config. |
| `shared/components` | Reusable UI components with inputs and outputs that allow use across features. |
| `shared/directives` | Reusable template behavior. |
| `shared/pipes` | Reusable display transformations. |
| `shared/validators` | Reusable form validation rules. |
| `shared/utils` | Reusable, framework-independent helpers. |
| `layouts/public-layout` | Shell for public views such as sign-in and registration. |
| `layouts/dashboard-layout` | Shell for authenticated views, with navigation appropriate to the current role and a child router outlet. |
| `features` | Business workflows, their route-level views, and their API services and models. |
| `environments` | Public, build-specific settings when needed. Angular bundles are visible to users, so keep credentials and secrets out of this directory. Add file replacements only when a build needs separate values. |
| `docs` | Frontend architecture and developer documentation. |

## Features and naming

A **view** is a component rendered for a route. It composes the screen, reads route context, and coordinates feature services. Place it under `features/<feature>/views/`. A reusable **component** renders a piece of UI that can be embedded in a view or layout. Keep it in `features/<feature>/components/` when it serves one feature, or in `shared/components/` once multiple features need it.

Use lowercase, kebab-case names and the existing Angular CLI style. For example, an account detail view can live in `views/account-detail-view/` with `account-detail-view.ts`, `account-detail-view.html`, `account-detail-view.css`, and `account-detail-view.spec.ts`. Use `AccountDetailView` for the class and the `app-` prefix for selectors. Reusable components and layouts follow the same file pattern using their own names.

Place feature-specific services in `services/` and TypeScript contracts in `models/` within the owning feature. Use descriptive names such as `accounts-api.service.ts` and `account.model.ts`. Keep request and response types close to the API service that uses them. Use `core` for contracts and services that genuinely span the application. Keep `shared` independent of feature business logic and API calls.

When a feature adds routes, define them in a file such as `accounts.routes.ts` at the feature root. The root `app.routes.ts` can then compose feature routes and load standalone views or route groups lazily.

## Standalone Angular and unit tests

`src/main.ts` bootstraps the standalone root component using the providers in `app.config.ts`. Define template dependencies in each standalone component's `imports` and register application-wide providers in the application configuration as they are needed. Keep feature behavior inside the owning feature.

Keep each `.spec.ts` alongside the implementation it covers. Use Vitest through `npm.cmd test -- --watch=false`. Use Angular's `TestBed` for tests that need Angular rendering or dependency injection. Follow the existing EditorConfig and Prettier settings, including two-space indentation and single quotes in TypeScript.

## Spring Boot integration

Feature API services should use relative request URLs under `/api`. The existing Angular development proxy forwards `/api/**` to Spring Boot at `http://localhost:8080`, preserving the path. Preserve the backend's endpoint prefixes, including `/api/auth`, `/api/accounts`, and `/api/v1/bank`. Deployments using relative URLs need the frontend origin to forward `/api` to Spring Boot because the Angular development proxy applies to `ng serve`.

Spring Security uses an HTTP session identified by the browser's `JSESSIONID` cookie. The frontend can recover the session identity with `GET /api/auth/me`. Before login, fetch `GET /api/auth/csrf` and send the returned token using the response's `headerName` field, currently `X-CSRF-TOKEN`. Fetch a fresh token after successful login because Spring rotates the session ID and clears the previous token. Include a valid CSRF token on subsequent protected state-changing requests, including logout. Registration is the configured CSRF exception. The CSRF interceptor adds the header to eligible writes under `/api/`. The token stays in memory.

Treat `401` on protected operations as a missing or expired session and `403` as a denied request, which can include a CSRF failure. Spring Boot enforces permissions and account ownership. The [routing guide](routing.md) explains session verification, invalid credentials and expiration.

## Feature boundaries

| Feature | Owns |
| --- | --- |
| `auth` | Public sign-in and registration views. Application-wide session state belongs in `core`. |
| `customer` | Customer dashboard and entry points to customer workflows. |
| `accounts` | Customer account lists and details under `/api/accounts`, subject to ownership rules. |
| `applications` | Individual and joint applications, pending invitations, and invitation decisions. |
| `transactions` | Deposit, withdrawal, and transfer logic. Keep the customer and admin endpoint paths and access rules explicit. Service, models and checks: [transactions.md](transactions.md). |
| `employee` | Staff customer lookup and account approval or denial. Both employees and administrators can use these workflows. |
| `admin` | Administrator-only account browsing and cancellation, plus entry points to authorized transaction actions. |
| `errors` | Route-level error views such as access denied and not found. |

## Identity and data flow

The root component listens for the session change marker in browser storage. It hides the previous document and reloads so the server can identify the current session. SessionService restores identity through `/api/auth/me`. A stored username or role cannot authorize a route. The authentication guard checks sign-in before the role guard. Internal return URLs must be valid for the new role. A restored account ID is only a selection hint and must match a currently eligible account.

Customer account reads populate the sidebar eligibility state. Dashboard totals count unique approved accounts and include a shared balance once. Invitation counts come from a separate request. Employee and administrator customer views share StaffCustomers and application review under different guarded parents. Admin account access uses AdminAccountService.

The transaction views validate cents, capture the reviewed account IDs and amount, and disable repeat submissions. TransactionClient maps each successful response to the expected approved source. Network failures, server errors and unreadable successes lock review until balances are refreshed. Reverification after a denied customer write discards the old form. Only the same verified customer receives the refusal notice.

See the [Spring controller contracts](../../backend/README.md#api-overview), [transaction guide](transactions.md) and [release evidence](../../docs/release.md).

## Adding a feature

1. Find the feature that owns the workflow or add a directory under `src/app/features/`.
2. Add standalone route-level components under `views/` and add feature-local components, services, or models only as needed.
3. Check method, path, request and response shapes, and permissions against the Spring Boot contract before wiring an API service.
4. When implementing a route, put it in the feature's routing file and connect it through `app.routes.ts` under the appropriate layout.
5. Add colocated tests for the behavior and run `npm.cmd run build` and `npm.cmd test -- --watch=false` from `frontend/`.

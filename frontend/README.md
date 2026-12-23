# Arcstone Bank frontend

The Angular 22 standalone SPA uses lazy role areas, signals, RxJS, HttpClient and shared design components. Customer, employee and administrator routes share DashboardLayout. See [supported features](../README.md) and the [route map](docs/routing.md).

See the [Angular architecture guide](docs/architecture.md) for the directory structure and conventions for adding features.

See the [design system](docs/design-system.md) for colours, typography, and the CSS classes to use. With the dev server running, open http://localhost:4200/style-guide to see every element rendered.

See [navigation](docs/navigation.md) for the role-based sidebar, header, and session.

See [bank accounts](docs/accounts.md) for the account service, models, and data rules.

See [deployment](docs/deployment.md) for production hosting on S3 and CloudFront, Jenkins releases and rollback.

## Local development

Use Node.js 26 and npm. For other runtimes consult the locked CLI engine range. In one PowerShell terminal, follow the [backend README](../backend/README.md#local-setup) to prepare local PostgreSQL and start Spring Boot from `backend/`.

```powershell
.\mvnw.cmd clean "-Dmaven.compiler.proc=full" spring-boot:run
```

In a second terminal, run these commands from the repository root:

```powershell
cd frontend
npm.cmd ci
npm.cmd start
```

Open http://localhost:4200. During local development, Angular forwards `/api/**` to Spring Boot at `http://localhost:8080`, preserving the request path and method. Use relative API URLs such as `/api/auth/csrf` in frontend code. Restart Angular after changing `proxy.conf.json`.

### Verify the proxy

```powershell
curl.exe -i http://localhost:4200/api/auth/csrf
```

Expect HTTP 200 and a JSON response with `headerName` set to `X-CSRF-TOKEN` and a `token` value. A fresh session also receives a `JSESSIONID` cookie.

To verify login, use the same browser session for each request. Fetch `GET /api/auth/csrf`, send its token in the returned header on `POST /api/auth/login`, then call `GET /api/auth/me` and verify it returns the signed-in user. Fetch a fresh CSRF token after login before making another request that requires it.

## API error handling and CSRF

Use Angular `HttpClient` with relative `/api/...` URLs so requests go through the development proxy and the shared interceptors.

- The error interceptor converts HTTP failures into `ApiError`. Use `status` and `code` for feature-specific behavior and `fieldErrors` to display validation messages next to form fields
- The shared banner displays frontend-defined messages. Set `HANDLE_ERROR_INLINE` only when the calling feature displays errors itself.
- Handle `INVALID_CREDENTIALS` on the sign-in form. Use `AUTHENTICATION_REQUIRED` to detect a missing or expired session. A `403` indicates a denied request and does not automatically sign the user out.
- Failed writes, including financial transactions, are never automatically retried by these interceptors.

Spring Boot uses a session cookie and returns the CSRF token from `GET /api/auth/csrf`. The CSRF interceptor attaches the cached token to protected API writes. After successful sign-in, `AuthService` discards the pre-login token and fetches a new one for subsequent writes. Successful logout clears the cache.

### Run the frontend checks

From `frontend/`:
```powershell
npm.cmd test -- --watch=false
npm.cmd run build
```

The CSRF reuse test uses Angular's HTTP testing backend. It checks that login waits for the initial token, refreshes it once after login, and reuses the refreshed token on two later writes without another token request.

## Regression and browser testing

The December 22 local build passed, with 792 Vitest tests in 61 files. Angular writes the production browser bundle to `dist/banking-frontend/browser`. Serving those files separately requires SPA fallback to index.html and forwarding `/api` on the same origin.

Use the [demo checklist](../docs/demo.md) for a manual run against an isolated local database. The browser automation used for [release verification](../docs/release.md) ran outside the dependency manifest. There is no npm end-to-end script. The HTTP unit suite uses test doubles, so it cannot replace real session, proxy and database checks.

## Feature references

- [Customer summary and quick actions](docs/customer-dashboard.md)
- [Deposits, withdrawals, transfers and uncertain results](docs/transactions.md)
- [Shared components](docs/shared-components.md) and [layout](docs/layouts.md)
- [Backend REST table](../backend/README.md#api-overview)

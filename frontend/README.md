# BankingFrontend

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.0.

See the [Angular architecture guide](docs/architecture.md) for the directory structure and conventions for adding features.

See the [design system](docs/design-system.md) for colours, typography, and the CSS classes to use. With the dev server running, open http://localhost:4200/style-guide to see every element rendered.

See [navigation](docs/navigation.md) for the role-based sidebar, header, and session.

See [bank accounts](docs/accounts.md) for the account service, models, and data rules.

## Local development

In one PowerShell terminal, start Spring Boot from `backend/`. Set up the database as described in the [backend README](../backend/README.md).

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

Expect HTTP 200 and a JSON response with `headerName` set to `X-CSRF-TOKEN` and a `token` value. A fresh session also receives a `JSESSSIONID` cookie.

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

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.


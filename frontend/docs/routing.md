# Application routing

Angular uses path-based routes. The root hosts the global dismissible notification banner and the router outlet. Public Layout has its own outlet for auth views. Dashboard Layout is a component parent with an empty path, so it adds no URL segment.

## Active production routes

| Path | Destination |
| --- | --- |
| `/` | Full-match redirect through `/login` and its guest guard. |
| `/login`, `/register` | Public forms for signed-out visitors. Authenticated users go to their role dashboard. |
| `/access-denied` | Access Denied with role-aware recovery links. |
| `/not-found` | Not Found with a link to the sign-in route. |
| Any unmatched URL | The last route, `**`, renders Not Found at the original URL. |

## Protected dashboard hierarchy

The production router mounts Dashboard Layout with authentication and per-role guards. The customer dashboard, accounts, account details, application tracker and invitations have real views. The pending preview opens `/customer/applications?status=PENDING` and Quick Actions opens `/customer/applications`. `/customer/transactions/deposit` and `/customer/transactions/withdraw` open the deposit and withdrawal page. `/admin/transactions` and its deposit, withdraw and transfer routes open the administrator transaction pages. `/customer/transactions` redirects to My Accounts. The transfer form opens at `/customer/transactions/transfer`. The administrator dashboard links to the shared staff directory, application review, account management and financial operations.

```text
Dashboard Layout (no path segment)
├── /customer → /customer/dashboard
│   ├── /customer/dashboard
│   ├── /customer/accounts
│   ├── /customer/accounts/:id
│   ├── /customer/applications
│   ├── /customer/applications/individual
│   ├── /customer/applications/joint
│   ├── /customer/invitations
│   ├── /customer/transactions
│   ├── /customer/transactions/deposit
│   ├── /customer/transactions/withdraw
│   └── /customer/transactions/transfer
├── /employee → /employee/dashboard
│   ├── /employee/dashboard
│   ├── /employee/customers
│   ├── /employee/customers/:id
│   └── /employee/applications
└── /admin → /admin/dashboard
    ├── /admin/dashboard
    ├── /admin/customers and /admin/customers/:id
    ├── /admin/accounts
    ├── /admin/accounts/:id
    ├── /admin/applications
    ├── /admin/transactions
    ├── /admin/transactions/deposit
    ├── /admin/transactions/withdraw
    └── /admin/transactions/transfer
```

Each role redirect uses `pathMatch: 'full'`. The dashboard shell definition is in `layouts/dashboard-layout/dashboard-layout.routes.ts`. It uses `loadChildren` for the customer, employee, and admin route arrays. Customer delegates accounts, applications, and transactions to their feature route arrays. Admin keeps its own arrays (`adminAccountsRoutes`, `adminTransactionsRoutes`); customers use `customerAccountsRoutes` and `customerTransactionsRoutes`, so customer-only views never appear under `/admin` and admin views never appear under `/customer`. The public shell lazy-loads `auth.routes.ts`. The root appends the error route definitions from `errors.routes.ts`; their components load on demand through `loadComponent`.

## Customer navigation

The [customer destination configuration](customer-dashboard.md#customer-destinations) controls the application and transaction links. The customer sidebar omits empty groups. Account cards route to `/customer/accounts/:id`. Configured financial shortcuts on the list and details pass `?accountId=<id>`. Dashboard and sidebar shortcuts leave selection to the transaction page.

## Integrating feature views and guards

1. In the feature routing file, replace the unavailable loader on the relevant route with a lazy import of the standalone view under that feature's `views/`. Preserve path parameters and update route tests as the real view lands.
2. Before replacing shared account or transaction destinations, coordinate their customer and admin contracts. Use separate route arrays where permissions or behavior differ.
3. Keep child routes under the existing authentication and role guards. Test direct loads and child navigation with signed-out, authorized and wrong-role sessions. Spring Boot continues to enforce API permissions.

## Browser verification

From `frontend/`, run `npm.cmd start` and open the dev server URL. While signed out, visit `/` and verify it redirects to `/login`. Open or refresh `/login`, `/register`, `/access-denied`, `/not-found`, and `/missing/example?source=test`. Check that only the auth paths use Public Layout and that the unknown URL stays in the address bar. Follow the Not Found sign-in link and use Back and Forward. At 320px, tab to the skip link and verify it becomes visible and moves focus into the main landmark. Open `/customer/applications` while signed out and verify the login redirect. After customer sign-in, check the tracker and its pending filter. The unit suite verifies that the root notification persists across route changes and can be dismissed.

For deployment, configure the hosting server to serve Angular's `index.html` for frontend paths while forwarding `/api/**` to Spring Boot and continuing to serve static assets. The development server's refresh behavior does not validate production hosting.

## Access denied
`/access-denied` displays a 403 permission message. The role guard can send
an authenticated user here when their role does not permit a protected route.

The route resolves the session before rendering, including after a reload. It uses `ROLE_HOME` for the
**Return to Dashboard** link and `/login` for signed-out users. If an
authenticated user has a missing or unsupported role, the page offers a
**Log Out** action through `SessionService`. Rendering the page alone
preserves the session.

Spring returns the same 403 code (`ACCESS_DENIED`) for permission and CSRF failures. The interceptor passes the error to the operation and uses neutral feedback unless the feature handles it inline. It preserves the session and never guesses the cause, navigates away or retries the write. A distinct server code would be needed for more specific guidance.

## Session verification

On the first visit to an authentication, protected or Access Denied route, `SessionService.getUser()` shares one `GET /api/auth/me` while initializing. The tab's stored profile cannot grant access. Spring manages the session cookie.

- A valid identity establishes the authenticated state after CSRF prefetch. If prefetch fails, the next user-initiated write must obtain a token before sending.
- A 401 during initialization establishes the unauthenticated state without a warning. Failed login credentials stay on the form.
- A network failure, server error or malformed identity produces `verification-error`. Banking content stays hidden. Refresh to verify again.
- A protected 401 for the active identity clears identity and CSRF state immediately. The user sees one expiration warning and a login redirect. Late failures from an earlier identity cannot sign out a new one.

Child guards require each area's own role. For a shared route, pair `authGuard` with `roleGuard` and set `data.roles` to a known role or a nonempty list such as `['EMPLOYEE', 'ADMIN']`. Missing or invalid permissions deny access. Spring Security remains responsible for endpoint authorization.

Login rechecks the requested internal path against the verified role. Supported query parameters and fragments survive. External URLs, unsupported paths, extra outlets and matrix parameters fall back to the role dashboard.

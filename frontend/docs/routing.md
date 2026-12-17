# Application routing

Angular uses path-based routes. The root hosts the global dismissible notification banner and the router outlet. Public Layout has its own outlet for auth views. Dashboard Layout is a component parent with an empty path, so it adds no URL segment.

## Active production routes

| Path | Destination |
| --- | --- |
| `/` | Full-match redirect to `/login`. |
| `/login`, `/register` | Sign-in and registration forms in Public Layout. |
| `/access-denied` | Access Denied with role-aware recovery links. |
| `/not-found` | Not Found with a link to the sign-in route. |
| Any unmatched URL | The last route, `**`, renders Not Found at the original URL. |

## Protected dashboard hierarchy

The production router mounts Dashboard Layout with authentication and per-role guards. The customer dashboard, accounts, account details, application tracker and invitations have real views. The pending preview opens `/customer/applications?status=PENDING` and Quick Actions opens `/customer/applications`. Both application submission routes and all transaction routes still render Route Unavailable.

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
    ├── /admin/customers
    ├── /admin/accounts
    ├── /admin/accounts/:id
    ├── /admin/applications
    ├── /admin/transactions
    ├── /admin/transactions/deposit
    ├── /admin/transactions/withdraw
    └── /admin/transactions/transfer
```

Each role redirect uses `pathMatch: 'full'`. The dashboard shell definition is in `layouts/dashboard-layout/dashboard-layout.routes.ts`. It uses `loadChildren` for the customer, employee, and admin route arrays. Customer delegates accounts, applications, and transactions to their feature route arrays. Admin reuses the accounts and transactions route arrays at the planned URLs. The public shell lazy-loads `auth.routes.ts`. The root appends the error route definitions from `errors.routes.ts`; their components load on demand through `loadComponent`.

## Integrating feature views and guards

1. In the feature routing file, replace the unavailable loader on the relevant route with a lazy import of the standalone view under that feature's `views/`. Preserve path parameters and update route tests as the real view lands.
2. Before replacing shared account or transaction destinations, coordinate their customer and admin contracts. Use separate route arrays where permissions or behavior differ.
3. Keep child routes under the existing authentication and role guards. Test direct loads and child navigation with signed-out, authorized and wrong-role sessions. Spring Boot continues to enforce API permissions.

## Browser verification

From `frontend/`, run `npm.cmd start` and open the dev server URL. Visit `/` and verify it redirects to `/login`. Open or refresh `/login`, `/register`, `/access-denied`, `/not-found`, and `/missing/example?source=test`. Check that only the auth paths use Public Layout and that the unknown URL stays in the address bar. Follow the Not Found sign-in link and use Back and Forward. At 320px, tab to the skip link and verify it becomes visible and moves focus into the main landmark. Open `/customer/applications` while signed out and verify the login redirect. After customer sign-in, check the tracker and its pending filter. The unit suite verifies that the root notification persists across route changes and can be dismissed.

For deployment, configure the hosting server to serve Angular's `index.html` for frontend paths while forwarding `/api/**` to Spring Boot and continuing to serve static assets. The development server's refresh behavior does not validate production hosting.

## Access denied
`/access-denied` displays a 403 permission message. The role guard can send
an authenticated user here when their role does not permit a protected route.

The page reads the current session state. It uses `ROLE_HOME` for the
**Return to Dashboard** link and `/login` for signed-out users. If an
authenticated user has a missing or unsupported role, the page offers a
**Log Out** action through `SessionService`. Rendering the page alone
preserves the session.

Keep API failures in context. A 401 follows the authentication flow.
A CSRF failure or an operation-specific 403 stays with the relevant
request or feature. An HTTP 403 alone does not trigger a redirect to
`/access-denied`.

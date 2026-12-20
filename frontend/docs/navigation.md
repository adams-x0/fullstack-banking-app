# Role-based navigation

Signed-in pages share one sidebar. It shows only the pages available to the user's role (customer, employee, or administrator). The sidebar and its list of links live in separate files, so adding a page means editing one config entry, not three sidebars.

## How it fits together

```text
SessionService.role()  ──►  getNavigationForRole(role)  ──►  <app-sidebar [items]>
 (core/services)             (core/constants/navigation.config.ts)   (shared/components/sidebar)
                                         ▲
                     APP_ROUTES (core/constants/app-routes.ts) ── dashboard-layout.routes.ts
                                                                  + features/*/*.routes.ts
```

The dashboard branches are mounted under authentication and role guards. See [routing](routing.md) for the available views.

| File | Purpose |
| --- | --- |
| `core/models/user-role.model.ts` | `UserRole` (`CUSTOMER`, `EMPLOYEE`, `ADMIN`) and display labels |
| `core/models/navigation-item.model.ts` | `NavigationItem`: `label`, `route`, optional `icon`, optional `children` |
| `core/constants/app-routes.ts` | Every in-app URL, plus `ROLE_HOME` (each role's dashboard) |
| `core/constants/navigation.config.ts` | `NAVIGATION_CONFIG`: the sidebar links for each role |
| `core/services/session.service.ts` | The signed-in user, the role, and `logout()` |
| `shared/components/sidebar/` | The single reusable sidebar |
| `shared/components/header/` | Top bar: navigation toggle, brand, and the signed-in user and role |
| `shared/components/icon/` | Inline line icons used by the navigation |
| `layouts/dashboard-layout/` | Connects the session, config, sidebar, and header, and handles the responsive behaviour |

## Navigation by role

| Customer | Employee | Administrator |
| --- | --- | --- |
| Dashboard | Dashboard | Dashboard |
| My Accounts | Customers | Customers |
| Applications | Applications | All Accounts |
| Invitations | | Applications |
| | | Transactions → Deposit, Withdraw, Transfer |
| Log out | Log out | Log out |

These lists follow the backend permissions in `backend/README.md`: employees approve applications but do not move money. Spring Boot still enforces every permission; hiding a link only keeps users from reaching pages that would return "Access denied". Transactions is an expandable group. It opens on its own when the current page is inside it.

Customer application and transaction shortcuts use [shared availability settings](customer-dashboard.md#connecting-a-completed-destination). Deposit and Withdraw are enabled (BANK-55); Transfer and the application forms stay hidden until their views ship. The transaction group appears only when at least one implemented action is eligible.

## Adding a page to the navigation

1. Add the URL to `APP_ROUTES` in `core/constants/app-routes.ts`.
2. Add the route to the feature's routing file (for example `features/customer/customer.routes.ts`). See [routing.md](routing.md).
3. Add a `NavigationItem` to that role's list in `NAVIGATION_CONFIG`. Use an icon name from `shared/components/icon/icon-paths.ts`.
4. Run the tests. `navigation.config.spec.ts` fails if a link points to a missing route, to another role's area, or to an unknown icon.

## Behaviour

| Screen | Sidebar | Header button |
| --- | --- | --- |
| Desktop, 1024px and up | Full width (16rem) | Collapses to an icon rail and back. The choice is remembered in `localStorage`. |
| Tablet, 768–1023px | Starts as the icon rail | Expands and collapses |
| Mobile, below 768px | Hidden, and opens as a drawer over the page | Opens and closes the drawer |

- The current page is highlighted, with a gold bar and a lighter background, and carries `aria-current="page"`.
- Links use `routerLink`, so moving between pages never reloads the browser.
- In the icon rail, each link has a tooltip (`title`) and keeps its text for screen readers. Choosing a group expands the sidebar.

## Keyboard and screen reader support

- The first Tab stop is **Skip to main content**.
- Every item is a native `<a href>` or `<button>`, so Tab, Shift+Tab, Enter, and Space work without extra code.
- The navigation is a `<nav aria-label="Main">` landmark. Group buttons use `aria-expanded` and `aria-controls`.
- The header button's label describes what it will do ("Collapse navigation", "Open navigation") and has `aria-expanded`.
- Mobile drawer:
  - Opening the drawer moves focus to the first link.
  - While the drawer is open the page behind it is `inert`, so focus cannot leave the drawer.
  - **Escape** or the backdrop closes the drawer and returns focus to the menu button.
  - Choosing a link closes the drawer.
- Focus rings are gold on the navy sidebar, with 5.6:1 contrast.

## Session and logout

`SessionService` holds the signed-in user, and the sidebar follows `session.role()`. Until a user is set, the sidebar shows no links and no Log out button. Login uses `session.loginHelper()` after validating the server response. Guards share `session.getUser()` on refresh.

**Log out** opens a confirmation dialog. Confirming sends a CSRF-protected
logout request through `AuthService`. While the request is pending, the
dashboard displays a loading message and removes the protected view.

Successful logout clears the local user and CSRF state and returns to
`/login`. An explicitly expired session also clears local state. If logout
cannot be confirmed, banking content stays hidden and the dashboard
displays an error with a **Retry logout** action.

## Pages not built yet

Every navigation link already has a route in the feature routing files. Pages whose feature is not built yet show `RouteUnavailable`. When a feature is ready, its owner replaces that route's `loadComponent`.

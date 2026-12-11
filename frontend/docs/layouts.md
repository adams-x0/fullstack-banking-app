# Application layouts

The Angular layouts provide standalone shells for routed views. Both render a header, a skip link, and a main landmark containing a child router outlet. Feature views own their headings and content.

| Component | Selector | Responsibility |
| --- | --- | --- |
| `PublicLayout` | `app-public-layout` | Centers public views such as login and registration in a constrained content area. |
| `DashboardLayout` | `app-dashboard-layout` | Shell for signed-in views. It shows the role-based sidebar and the top header around a wide content area. The same shell serves customer, employee, and administrator views. See [navigation.md](navigation.md). |

Both components accept a `brandName: string` input that defaults to the approved brand name, `APP_BRAND.name` in `core/constants/branding.ts`, and show it next to the logo using `<app-brand-logo>`. Colours come from the design system; see [design-system.md](design-system.md).

## Directory structure

```text
frontend/src/app/layouts/
├── public-layout/
│   ├── public-layout.ts
│   ├── public-layout.html
│   ├── public-layout.css
│   └── public-layout.spec.ts
└── dashboard-layout/
    ├── dashboard-layout.ts
    ├── dashboard-layout.html
    ├── dashboard-layout.css
    └── dashboard-layout.spec.ts
```

## Routing and feature integration

The routing owner can group feature routes under a layout parent. The example assumes `authRoutes` provides login and registration paths relative to its parent and `dashboardRoutes` provides the dashboard's feature paths. The guard and route arrays come from their respective owners.

```typescript
export const routes: Routes = [
  {
    path: 'auth',
    component: PublicLayout,
    children: authRoutes,
  },
  {
    path: 'dashboard',
    component: DashboardLayout,
    canActivate: [authenticatedGuard],
    canActivateChild: [dashboardAccessGuard],
    children: dashboardRoutes,
  },
];
```

Use the route paths and guard contracts agreed by the team. Register feature views in their feature routing files, and let the routing owner compose those routes, set default destinations, and replace the starter screen when production routes are ready. The current application has no production route entries for either shell.

`DashboardLayout` renders the navigation itself. It reads the signed-in role from `SessionService` and passes that role's list from `NAVIGATION_CONFIG` to `<app-sidebar>`, so no wrapper is needed. Content projected with the `dashboard-navigation` attribute still works. It appears in the top header, which suits extra header actions:

```html
<app-dashboard-layout>
  <nav dashboard-navigation aria-label="Quick actions">…</nav>
</app-dashboard-layout>
```

Authentication owners supply the real session (`SessionService.setUser()`), guards, and the sign-in page. Route protection applies at integration time. See [navigation.md](navigation.md).

## Styling

Set these CSS custom properties on the layout host or an enclosing element.

| Property | Fallback |
| --- | --- |
| `--layout-gutter` | `clamp(1rem, 4vw, 2rem)` |
| `--layout-header-max-width` | `80rem` |
| `--layout-content-max-width` | `32rem` for Public Layout and `80rem` for Dashboard Layout |
| `--shared-text` | `CanvasText` |
| `--shared-surface` | `Canvas` |
| `--shared-border` | `#737373` |
| `--shared-focus` | `currentColor` |

## Accessibility

The skip link is the first keyboard stop and becomes visible when focused. Activating it focuses the main landmark without changing the route or browser fragment. The main landmark uses `tabindex="-1"` so it can receive programmatic focus. Use one active layout per routed screen so the page has one main landmark. Give projected navigation a descriptive label and check its keyboard behavior and wrapping at narrow widths.

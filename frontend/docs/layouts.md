# Application layouts

The Angular layouts provide standalone shells for routed views. Both render a header, a skip link, and a main landmark containing a child router outlet. Feature views own their headings and content.

| Component | Selector | Responsibility |
| --- | --- | --- |
| `PublicLayout` | `app-public-layout` | Centers public views such as login and registration in a constrained content area. |
| `DashboardLayout` | `app-dashboard-layout` | Provides a wider content area and a header slot for navigation supplied by the integrating developer. The same shell serves customer, employee, and administrator views. |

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

For dashboard navigation, use a standalone route-host wrapper in place of `DashboardLayout` in the example. Import `DashboardLayout` in the wrapper and project the navigation using the `dashboard-navigation` attribute. The layout's outlet still renders the route's children.

```html
<app-dashboard-layout [brandName]="brandName">
  <nav dashboard-navigation aria-label="Dashboard">
    <!-- Render the navigation owner's links here. -->
  </nav>
</app-dashboard-layout>
```

The wrapper or navigation component supplies authorized links, current-page indications, and session controls. Authentication owners supply session state, guards, and logout behavior. Route protection applies at integration time.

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

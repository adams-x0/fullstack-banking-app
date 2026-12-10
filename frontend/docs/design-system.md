# Design system

The design system gives every customer, employee, and administrator view the same look. It is plain global CSS: design tokens (CSS custom properties) plus a small set of classes. There are no extra npm dependencies.

To see everything rendered, run `npm.cmd start` and open http://localhost:4200/style-guide.

## Files

```text
frontend/
├── public/
│   ├── images/logo.svg          Logo mark (also the browser tab icon)
│   └── icons/                   Static icon files, if any are needed later
└── src/
    ├── styles.css               Imports the files below, in this order
    └── styles/
        ├── variables.css        Design tokens + bridge to the shared components
        ├── typography.css       Base element styles, headings, text helpers, focus ring
        ├── buttons.css          .btn and its variants
        ├── forms.css            .form-field, .form-control, validation states
        ├── tables.css           .table-wrapper, .table, numeric cells, stacked mobile tables
        ├── cards.css            .card, .stat-card, account card sizing
        ├── feedback.css         .alert messages and account status colours
        ├── utilities.css        .visually-hidden, .stack, .cluster, .page-header, …
        └── responsive.css       .grid helpers, breakpoints, reduced-motion and high-contrast rules
```

Related TypeScript:

| File | Purpose |
| --- | --- |
| `src/app/core/constants/branding.ts` | App name, tagline, logo path, and `pageTitle()` for browser tab titles |
| `src/app/core/constants/breakpoints.ts` | Breakpoints for `window.matchMedia()` (same numbers as the CSS) |
| `src/app/shared/components/brand-logo/` | `<app-brand-logo>`: logo plus name, with a `tone="light"` version for dark backgrounds |
| `src/app/features/style-guide/` | The `/style-guide` page |

## Rules for developers

1. **Use tokens, not raw values.** Write `color: var(--color-text-muted)`, not `#475569`. Write `padding: var(--space-4)`, not `16px`.
2. **Use the global classes first** (`btn`, `form-control`, `card`, `table`, `alert`, `status-badge`). Add component CSS only for layout that is specific to that component.
3. **One `<h1>` per page**, then `<h2>` for sections and `<h3>` for card titles.
4. **One primary button per view.** In a row of buttons, the primary action goes last.
5. **Never use colour alone.** Status badges show the status word; errors show a message.
6. **Keep the focus ring.** Do not write `outline: none` unless you add a visible replacement.
7. **Component styles stay small.** Angular warns at 4 kB per component stylesheet.

## Brand

| Item | Value |
| --- | --- |
| Name | Arcstone Bank (`APP_BRAND.name`) |
| Tagline | Banking built on trust |
| Logo | An arch with a gold keystone on a navy square: `public/images/logo.svg` |
| Voice | Plain and calm. "Transfer complete", not "Woohoo!" |

To rename the app, change `branding.ts` and the `<title>` in `src/index.html`.

## Colour

| Token | Hex | Use for |
| --- | --- | --- |
| `--color-primary` | `#142D4E` | Sidebar, primary buttons |
| `--color-secondary` | `#2563EB` | Links, focus ring, informational accents |
| `--color-accent` | `#C5A059` | Decoration only (active nav indicator, featured card stripe). Never use it for text on light backgrounds (2.5:1). |
| `--color-success` | `#15803D` | Approved, completed |
| `--color-warning` | `#D97706` | Pending. Use it for icons and borders only (3.2:1 on white). |
| `--color-error` | `#DC2626` | Denied, failed, destructive buttons |
| `--color-info` | `#2563EB` | Neutral notices |
| `--color-text` | `#0F172A` | Body text |
| `--color-text-muted` | `#475569` | Secondary text, helper text |
| `--color-border` | `#CBD5E1` | Dividers and card outlines (decorative) |
| `--color-border-strong` | `#64748B` | Form control outlines |
| `--color-bg` / `--color-surface` | `#F4F6FA` / `#FFFFFF` | Page background / cards |

Each state colour also has `-strong` (text), `-subtle` (background), and `-border` versions, used by alerts and badges.

### Contrast (WCAG 2.2 AA)

AA requires at least 4.5:1 for normal text and 3:1 for large text and UI parts.

| Pair | Ratio |
| --- | --- |
| Text on white | 17.9:1 |
| Muted text on white | 7.6:1 |
| White on primary (buttons, sidebar) | 13.9:1 |
| White on secondary | 5.2:1 |
| White on error (danger button) | 4.8:1 |
| Sidebar text `#CBD5E1` on primary | 9.3:1 |
| Gold accent on primary | 5.6:1 |
| Success / warning / error / info text on their subtle backgrounds | 6.8:1 – 8.0:1 |
| Form control border on white | 4.8:1 |

## Typography

The font is the system UI font (San Francisco on Mac, Segoe UI on Windows). It needs no download.

| Element | Token | Size |
| --- | --- | --- |
| h1 page title | `--font-size-3xl` | 30px (24px on mobile) |
| h2 section | `--font-size-2xl` | 24px |
| h3 card title | `--font-size-xl` | 20px |
| h4 | `--font-size-lg` | 18px |
| Body, form controls | `--font-size-md` | 16px |
| Helper text, table cells | `--font-size-sm` | 14px |
| Badges, table headers | `--font-size-xs` | 12px |

Helper classes are `.text-muted`, `.text-sm`, `.lead`, and `.eyebrow` (a small uppercase label). Use `.amount` for money so the digits line up, and `.amount--large` for the big balance on a dashboard.

## Spacing, borders, shadows

- Spacing follows a 4px grid: `--space-1` (4px), `--space-2` (8), `--space-3` (12), `--space-4` (16), `--space-5` (20), `--space-6` (24), `--space-8` (32), `--space-10` (40), `--space-12` (48).
- Radius: `--radius-sm` (4px), `--radius-md` (8px, buttons and inputs), `--radius-lg` (12px, cards), `--radius-full` (badges).
- Shadows: `--shadow-sm` (cards), `--shadow-md` (hover), `--shadow-lg` (menus and drawers).
- Controls are at least `--control-height` (44px) tall, which is the minimum touch target.

## Components

### Buttons

```html
<button type="button" class="btn btn--primary">Submit</button>
<button type="button" class="btn btn--secondary">Cancel</button>
<button type="button" class="btn btn--danger">Delete</button>
```

Variants are `--primary`, `--secondary`, `--accent`, `--danger`, `--ghost`, and `--link`. Sizes are `--sm` and `--lg`. Add `--block` for a full-width button and `--icon` for a square, icon-only button, which needs an `aria-label`. Wrap a row of buttons in `.btn-group`.

If you use `aria-disabled="true"` to keep a button focusable, your click handler must still ignore activation.

### Forms

```html
<div class="form-field">
  <label class="form-label" for="amount">Amount</label>
  <p class="form-hint" id="amount-hint">Up to two decimal places.</p>
  <input class="form-control" id="amount" aria-describedby="amount-hint amount-errors"
         [attr.aria-invalid]="showErrors() ? 'true' : null" />
  <app-form-error messageId="amount-errors" [clientMessages]="errors()" [show]="showErrors()" />
</div>
```

- The red invalid style comes from `aria-invalid="true"`, so the visual state and the screen-reader state always match.
- `.input-group` with `.input-group__prefix` gives a field a fixed prefix such as `$`.
- `.form-check` holds a checkbox or radio. Use `.form-actions` for the buttons at the end of a form; they stack on mobile.

### Tables

Wrap every table in `.table-wrapper` with `role="region"`, an accessible name, and `tabindex="0"` so keyboard users can scroll it. Use `.cell-numeric` for amounts. Add `.table--stack` and a `data-label` on each `<td>` to turn each row into a card on phones.

### Cards

Use `.card` with `.card__header`, `.card__body`, and `.card__footer`. Use `.stat-card` for a dashboard figure and `.card--featured` for the gold accent stripe. Use the shared `<app-account-card>` for account summaries.

### Messages

Use `.alert` with `--success`, `--warning`, `--error`, or `--info`, and put `.alert__title` inside it. For success and error messages that the user can dismiss, use the shared `<app-success-message>` and `<app-error-message>`.

### Account status

| Status | Colour |
| --- | --- |
| APPROVED | Success (green) |
| PENDING | Warning (amber) |
| DENIED | Error (red) |
| CANCELLED | Neutral (grey) |
| UNKNOWN | Neutral, with a dashed border |

`<app-account-status-badge [status]="account.status" />` picks up these colours automatically. In plain HTML, use `<span class="status-badge status-badge--approved">Approved</span>`.

### Navigation

The sidebar uses the `--nav-*` tokens: a navy background, light text, a lighter navy active item, and a gold active indicator. It is `--nav-width` (16rem) wide when expanded and `--nav-width-collapsed` (4.5rem) when collapsed. The header is `--header-height` (4rem) tall.

## Shared components and layouts

The shared components and layouts read `--shared-*` variables (see `docs/shared-components.md`). `variables.css` maps those to brand tokens, so `<app-account-card>`, `<app-error-message>`, the confirmation dialog, the spinner, and the layouts are already on-brand. Do not override the `--shared-*` variables inside a feature.

## Responsive design

Write the mobile style first, then add `min-width` media queries.

| Name | Width | Typical layout |
| --- | --- | --- |
| Mobile | 0–767px | One column; navigation opens as a drawer |
| Tablet | 768–1023px | Two columns; sidebar collapsed to icons |
| Desktop | 1024px and up | Full sidebar; up to three columns |
| Wide | 1280px and up | Content capped at `--container-max-width` (80rem) |

Use `.grid` (auto-fitting cards), `.grid--2`, and `.grid--3` for layout. To hide something at one size, use `.hide-mobile`, `.hide-tablet-up`, `.hide-below-desktop`, or `.hide-desktop`. In TypeScript, use `MEDIA_QUERIES` from `breakpoints.ts`.

## Accessibility checklist

- Every interactive element is a real `<button>` or `<a>`, reachable with Tab, and shows the focus ring.
- Every form control has a `<label>`. Errors are linked with `aria-describedby` and flagged with `aria-invalid`.
- Text meets 4.5:1 contrast, and borders and icons meet 3:1. Use the tokens above to stay within these limits.
- Icon-only buttons have an `aria-label`. Decorative images use `alt=""`.
- Animations switch off when the user turns on "reduce motion". Borders stay visible in Windows high-contrast mode.
- Touch targets are at least 44px tall.

## Changing the design system

1. Change or add the token in `variables.css`. Do not hard-code the new value in a component.
2. If you add a colour, check its contrast and add it to the table above.
3. Show the change on `/style-guide` so reviewers can see it.
4. Run `npm.cmd run build` and `npm.cmd test -- --watch=false`.

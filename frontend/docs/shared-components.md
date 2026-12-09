# Shared UI components

Import each standalone component from its directory under `src/app/shared/components/` and add its class to the consuming component's `imports`. The examples below use Angular template bindings. The parent owns state, API calls, navigation, and business rules.

## Loading Spinner

`LoadingSpinner` uses `app-loading-spinner`. It communicates that work is in progress.

- Inputs are `label: string` (defaults to `Loading`) and `size: 'small' | 'medium' | 'large'` (defaults to `medium`).
- The visible label is announced with `role="status"`. The decorative spinner is hidden from assistive technology, and animation respects reduced-motion preferences.
- Customize `--spinner-size`, `--spinner-track`, and `--spinner-indicator`. The feature can set `aria-busy` on the region being updated.

```html
@if (loading()) {
  <app-loading-spinner label="Loading accounts" size="small" />
}
```

## Confirmation Dialog

`ConfirmationDialog` uses `app-confirmation-dialog`. It asks users to confirm or cancel an action.

- Inputs are `open: boolean` (defaults to `false`), required `title` and `message` strings, `confirmLabel` and `cancelLabel` strings (default to `Confirm` and `Cancel`), and `tone: 'default' | 'danger'` (defaults to `default`).
- Outputs are `confirmed` and `cancelled`, both without a payload. The component emits at most one outcome for each open cycle. Set `open` to `false` after either output so it closes and can be reopened. Keep the dialog mounted while changing `open`.
- The native modal dialog supplies modal focus behavior and background inertness. It has an accessible name, initially focuses Cancel, and treats Escape as cancellation. Keep the opening control mounted to give the browser a focus restoration target.
- Customize `--dialog-backdrop` and `--dialog-danger-border` along with the shared surface and button variables.

```html
<button type="button" [disabled]="submitting()" (click)="confirmOpen.set(true)">
  Review transfer
</button>
<app-confirmation-dialog
  [open]="confirmOpen()"
  title="Confirm transfer"
  message="Send the amount shown in your transfer review?"
  confirmLabel="Send transfer"
  cancelLabel="Keep reviewing"
  tone="danger"
  (confirmed)="confirmTransfer()"
  (cancelled)="confirmOpen.set(false)"
/>
```

In `confirmTransfer()`, close the dialog and acquire a feature-level in-flight guard synchronously before submitting. Keep the guard active until the request settles. The dialog prevents duplicate output within one opening. The feature is responsible for duplicate submissions across reopenings or retries. Coordinate server-side idempotency separately if the workflow requires safe retry after an uncertain outcome.

## Error Message

`ErrorMessage` uses `app-error-message`. It presents a failure or blocking issue.

- Inputs are required `message: string`, optional `title: string`, `dismissible: boolean` (defaults to `false`), and `dismissLabel: string` (defaults to `Dismiss`).
- `dismissed` emits without a payload. Clear the parent's error state to remove the message.
- The message uses `role="alert"`. The optional dismiss button is keyboard accessible. Customize `--error-message-accent`.

```html
@if (transferError(); as error) {
  <app-error-message
    title="Transfer failed"
    [message]="error"
    [dismissible]="true"
    dismissLabel="Dismiss transfer error"
    (dismissed)="transferError.set(null)"
  />
}
```

## Success Message

`SuccessMessage` uses `app-success-message`. It acknowledges a completed action.

- Inputs are required `message: string`, optional `title: string`, `dismissible: boolean` (defaults to `false`), and `dismissLabel: string` (defaults to `Dismiss`).
- `dismissed` emits without a payload. Clear the parent's notice state to remove it.
- The message uses the polite `status` role. Customize `--success-message-accent`.

```html
@if (applicationSubmitted()) {
  <app-success-message
    message="Your account application was submitted."
    [dismissible]="true"
    (dismissed)="applicationSubmitted.set(false)"
  />
}
```

## Empty State

`EmptyState` uses `app-empty-state`. It explains an empty result and optionally provides a next action.

- Inputs are required `title: string` and optional `description: string` and `actionLabel: string`.
- `actionRequested` emits without a payload when the optional native button is activated. The parent supplies meaningful action text and handles navigation or other behavior.
- Customize the shared surface and button variables. Render the empty state once loading succeeds and the result is empty.

```html
<app-empty-state
  title="No accounts yet"
  description="Apply for an account to get started."
  actionLabel="Start an application"
  (actionRequested)="startApplication()"
/>
```

## Account Status Badge

`AccountStatusBadge` uses `app-account-status-badge`. It displays an account's lifecycle status.

- Required input `status: AccountStatus` accepts `PENDING`, `APPROVED`, `DENIED`, `CANCELLED`, and the frontend fallback `UNKNOWN`. There are no outputs.
- The backend uses string fields constrained by the database schema. Map unrecognized values to `UNKNOWN` in the feature. Ownership invitation statuses have a separate lifecycle.
- Status text is visible independently of color. Customize `--account-status-text`, `--account-status-surface`, and `--account-status-border`.

```html
<app-account-status-badge [status]="account.status" />
```

## Account Card

`AccountCard` uses `app-account-card`. It shows an account summary and an optional action.

- Required input `account: Readonly<AccountCardData>` contains `id: string`, `type: 'INDIVIDUAL' | 'JOINT'`, `status: AccountStatus`, and `balanceText: string`. Optional `actionLabel: string` displays a button. `actionRequested` emits the account ID as a string.
- Map the DTO in the feature. Format the balance with the feature's currency and locale, including a zero value. Use a null check for a missing balance. A customer record without an account can use Empty State.
- The action's accessible name includes the visible label and account ID. Customize the shared surface, button, and badge variables.

```html
<app-account-card
  [account]="{ id: '42', type: 'JOINT', status: 'APPROVED', balanceText: '$0.00' }"
  actionLabel="View details"
  (actionRequested)="openAccount($event)"
/>
```

## Form Error

`FormError` uses `app-form-error`. It groups client and server validation messages for a field.

- `messageId: string` is required. Use a unique ID for each field and reference it in the field's `aria-describedby`.
- `clientMessages: readonly string[]` and `serverMessages: readonly string[]` both default to an empty array. The component omits blank and repeated messages.
- `show: boolean` defaults to `false`. Set the field's `aria-invalid` when displaying validation errors. The persistent live region politely announces message changes.
- Map the backend's `fieldErrors` in the consuming feature and clear stale server messages when the field changes.
- Customize the message color with `--form-error-text`, which falls back to `--shared-text`. Form Error has no outputs.

```html
<label for="email">Email</label>
<input
  id="email"
  type="email"
  [formControl]="email"
  aria-describedby="email-errors"
  [attr.aria-invalid]="showEmailErrors() ? 'true' : null"
/>
<app-form-error
  messageId="email-errors"
  [clientMessages]="emailClientMessages()"
  [serverMessages]="emailServerMessages()"
  [show]="showEmailErrors()"
/>
```

## Shared styling and browser checks

Set custom properties on a component host or an enclosing element. Surface components use `--shared-text`, `--shared-surface`, `--shared-border`, `--shared-radius`, and `--shared-padding`. Buttons also use `--shared-action-background` and `--shared-focus`. When overriding defaults, check contrast and focus visibility.

In a browser, open a confirmation dialog from a focused button. Verify initial focus on Cancel, visible focus while tabbing forward and backward within the modal, and that background controls cannot be activated. Press Escape and verify cancellation and restoration of focus to the opener. Reopen it, rapidly activate Confirm with the keyboard and pointer, and verify one confirmation. Repeat at a narrow viewport with zoom and check that the message and both actions remain reachable. Use a screen reader to check the dialog name and the message live regions.

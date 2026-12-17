/**
 * Whether an action may be offered, and why not when it can't.
 * This is a frontend pre-check only: the backend still decides every transaction.
 */
export interface AccountActionAvailability {
  allowed: boolean;
  /** A message for the customer, set only when the action is not allowed. */
  reason?: string;
}

/** Every action for one account, ready for a template. */
export interface AccountActions {
  viewDetails: boolean;
  deposit: boolean;
  withdraw: boolean;
  transfer: boolean;
  /** Why the money actions are missing; null when they are all available. */
  restriction: string | null;
}

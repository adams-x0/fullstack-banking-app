/** Account types the backend uses (accounts.account_type). */
export const ACCOUNT_TYPES = ['INDIVIDUAL', 'JOINT'] as const;

export type AccountType = (typeof ACCOUNT_TYPES)[number];

/** True only for a known account type. */
export function isAccountType(value: unknown): value is AccountType {
  return typeof value === 'string' && (ACCOUNT_TYPES as readonly string[]).includes(value);
}
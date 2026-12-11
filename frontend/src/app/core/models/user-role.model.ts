/** Roles returned by the Spring Boot API (bank_users.role). */
export const USER_ROLES = ['CUSTOMER', 'EMPLOYEE', 'ADMIN'] as const;

export type UserRole = (typeof USER_ROLES)[number];

/** Human-readable role names for the UI. */
export const ROLE_LABELS: Readonly<Record<UserRole, string>> = {
  CUSTOMER: 'Customer',
  EMPLOYEE: 'Employee',
  ADMIN: 'Administrator',
};

export function isUserRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

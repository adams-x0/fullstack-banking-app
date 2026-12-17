import type { UserRole } from '../models/user-role.model';

/**
 * Every in-app URL in one place. Use these instead of typing paths by hand,
 * e.g. router.navigateByUrl(APP_ROUTES.customer.accounts).
 * The matching routes are defined in app.routes.ts, auth.routes.ts,
 * dashboard-layout.routes.ts and the feature *.routes.ts files
 * (app.routes.spec.ts checks every navigation link resolves).
 */
export const APP_ROUTES = {
  login: '/login',
  register: '/register',
  accessDenied: '/access-denied',
  styleGuide: '/style-guide',
  customer: {
    root: '/customer',
    dashboard: '/customer/dashboard',
    accounts: '/customer/accounts',
    applications: '/customer/applications',
    individualApplication: '/customer/applications/individual',
    jointApplication: '/customer/applications/joint',
    invitations: '/customer/invitations',
    transactions: '/customer/transactions',
    deposit: '/customer/transactions/deposit',
    withdraw: '/customer/transactions/withdraw',
    transfer: '/customer/transactions/transfer',
  },
  employee: {
    root: '/employee',
    dashboard: '/employee/dashboard',
    customers: '/employee/customers',
    applications: '/employee/applications',
  },
  admin: {
    root: '/admin',
    dashboard: '/admin/dashboard',
    customers: '/admin/customers',
    accounts: '/admin/accounts',
    applications: '/admin/applications',
    transactions: '/admin/transactions',
    deposit: '/admin/transactions/deposit',
    withdraw: '/admin/transactions/withdraw',
    transfer: '/admin/transactions/transfer',
  },
} as const;

/** Where each role lands after signing in. */
export const ROLE_HOME: Readonly<Record<UserRole, string>> = {
  CUSTOMER: APP_ROUTES.customer.dashboard,
  EMPLOYEE: APP_ROUTES.employee.dashboard,
  ADMIN: APP_ROUTES.admin.dashboard,
};

/** The URL prefix that belongs to each role's area of the app. */
export const ROLE_ROOT: Readonly<Record<UserRole, string>> = {
  CUSTOMER: APP_ROUTES.customer.root,
  EMPLOYEE: APP_ROUTES.employee.root,
  ADMIN: APP_ROUTES.admin.root,
};

import {
  APPLICATION_LINKS,
  FINANCIAL_LINKS,
  type CustomerDestinations,
} from './customer-destinations';
import type { NavigationItem } from '../models/navigation-item.model';
import type { UserRole } from '../models/user-role.model';
import { APP_ROUTES } from './app-routes';

/**
 * The sidebar for each role. This is the only place navigation is defined:
 * one reusable <app-sidebar> renders whichever list matches the signed-in
 * user's role. Logout is always shown at the bottom of the sidebar, so it is
 * not listed here.
 *
 * Only list pages the backend lets that role use (see backend/README.md):
 * the server still enforces permissions, but users should never be shown a
 * link that will only return "Access denied".
 */
export const NAVIGATION_CONFIG: Readonly<Record<UserRole, readonly NavigationItem[]>> = {
  CUSTOMER: [
    { label: 'Dashboard', route: APP_ROUTES.customer.dashboard, icon: 'dashboard' },
    { label: 'My Accounts', route: APP_ROUTES.customer.accounts, icon: 'wallet' },
    { label: 'Applications', route: APP_ROUTES.customer.applications, icon: 'file-plus' },
    { label: 'Invitations', route: APP_ROUTES.customer.invitations, icon: 'mail' },
  ],
  EMPLOYEE: [
    { label: 'Dashboard', route: APP_ROUTES.employee.dashboard, icon: 'dashboard' },
    { label: 'Customers', route: APP_ROUTES.employee.customers, icon: 'users' },
    { label: 'Applications', route: APP_ROUTES.employee.applications, icon: 'clipboard' },
  ],
  ADMIN: [
    { label: 'Dashboard', route: APP_ROUTES.admin.dashboard, icon: 'dashboard' },
    { label: 'Customers', route: APP_ROUTES.admin.customers, icon: 'users' },
    { label: 'All Accounts', route: APP_ROUTES.admin.accounts, icon: 'wallet' },
    { label: 'Applications', route: APP_ROUTES.admin.applications, icon: 'clipboard' },
    {
      label: 'Transactions',
      route: APP_ROUTES.admin.transactions,
      icon: 'banknote',
      children: [
        { label: 'Deposit', route: APP_ROUTES.admin.deposit, icon: 'deposit' },
        { label: 'Withdraw', route: APP_ROUTES.admin.withdraw, icon: 'withdraw' },
        { label: 'Transfer', route: APP_ROUTES.admin.transfer, icon: 'transfer' },
      ],
    },
  ],
};

/** Navigation for a role. Returns an empty list when nobody is signed in. */
export function getNavigationForRole(
  role: UserRole | null | undefined,
  destinations?: CustomerDestinations,
): readonly NavigationItem[] {
  if (!role) return [];
  const items = NAVIGATION_CONFIG[role] ?? [];
  if (role !== 'CUSTOMER' || !destinations) return items;

  const applications = APPLICATION_LINKS.filter((link) =>
    destinations.applications.includes(link.type),
  );
  const children = FINANCIAL_LINKS.filter((link) =>
    destinations.transactions.includes(link.action),
  );
  if (!applications.length && !children.length) return items;
  const customerItems: NavigationItem[] = [...items, ...applications];
  if (children.length) {
    customerItems.push({
      label: 'Transactions',
      route: APP_ROUTES.customer.transactions,
      icon: 'banknote',
      children,
    });
  }
  return customerItems;
}

/** Every link in a navigation list, with groups flattened into their children. */
export function flattenNavigation(items: readonly NavigationItem[]): NavigationItem[] {
  return items.flatMap((item) =>
    item.children?.length ? flattenNavigation(item.children) : [item],
  );
}

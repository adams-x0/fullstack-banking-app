import { InjectionToken } from '@angular/core';
import type { AccountType } from '../../features/accounts/models/account-type.model';
import type { FinancialAction } from '../../features/accounts/models/account-action.model';
import { APP_ROUTES } from './app-routes';

export interface AdminDestinations {
  applications: readonly AccountType[];
  transactions: readonly FinancialAction[];
}

// Add a type or action only after its customer route loads the working view.
export const ADMIN_DESTINATIONS = new InjectionToken<AdminDestinations>(
  'Admin destinations',
  {
    providedIn: 'root',
    factory: () => ({ applications: [], transactions: ['DEPOSIT', 'WITHDRAW'] }),
  },
);

const routes = APP_ROUTES.admin;

export const ADMIN_FINANCIAL_LINKS = [
  {
    action: 'DEPOSIT',
    key: 'deposit',
    icon: 'deposit',
    label: 'Deposit',
    route: routes.deposit,
    preposition: 'to',
  },
  {
    action: 'WITHDRAW',
    key: 'withdraw',
    icon: 'withdraw',
    label: 'Withdraw',
    route: routes.withdraw,
    preposition: 'from',
  },
  {
    action: 'TRANSFER',
    key: 'transfer',
    icon: 'transfer',
    label: 'Transfer',
    route: routes.transfer,
    preposition: 'from',
  },
] as const;

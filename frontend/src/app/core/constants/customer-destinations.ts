import { InjectionToken } from '@angular/core';
import type { AccountType } from '../../features/accounts/models/account-type.model';
import type { FinancialAction } from '../../features/accounts/models/account-action.model';
import { APP_ROUTES } from './app-routes';

export interface CustomerDestinations {
  applications: readonly AccountType[];
  transactions: readonly FinancialAction[];
}

// Add a type or action only after its customer route loads the working view.
export const CUSTOMER_DESTINATIONS = new InjectionToken<CustomerDestinations>(
  'Customer destinations',
  {
    providedIn: 'root',
    factory: () => ({
      applications: ['INDIVIDUAL', 'JOINT'],
      transactions: ['DEPOSIT', 'WITHDRAW', 'TRANSFER'],
    }),
  },
);

const routes = APP_ROUTES.customer;
export const APPLICATION_LINKS = [
  {
    type: 'INDIVIDUAL',
    icon: 'file-plus',
    label: 'Apply for an individual account',
    route: routes.individualApplication,
  },
  {
    type: 'JOINT',
    icon: 'users',
    label: 'Apply for a joint account',
    route: routes.jointApplication,
  },
] as const;

export const FINANCIAL_LINKS = [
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

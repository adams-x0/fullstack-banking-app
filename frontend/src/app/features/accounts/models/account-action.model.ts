/** Things a customer can do with one bank account. */
export const ACCOUNT_ACTIONS = ['VIEW_DETAILS', 'DEPOSIT', 'WITHDRAW', 'TRANSFER'] as const;

export type AccountAction = (typeof ACCOUNT_ACTIONS)[number];

/** The actions that move money. TRANSFER means "use this account as the transfer source". */
export type FinancialAction = Exclude<AccountAction, 'VIEW_DETAILS'>;

export const FINANCIAL_ACTIONS: readonly FinancialAction[] = ['DEPOSIT', 'WITHDRAW', 'TRANSFER'];

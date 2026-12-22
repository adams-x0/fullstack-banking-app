import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';
import { Icon } from '../../../../shared/components/icon/icon';

/** /admin/transactions: the starting point for the three administrator money operations. */
@Component({
  selector: 'app-admin-transactions-home',
  standalone: true,
  imports: [RouterLink, Icon],
  templateUrl: './admin-transactions-home.html',
  styleUrl: './admin-transactions-home.css',
})
export class AdminTransactionsHome {
  protected readonly links = [
    {
      icon: 'deposit',
      label: 'Deposit',
      route: APP_ROUTES.admin.deposit,
      description: 'Add money to any approved account.',
    },
    {
      icon: 'withdraw',
      label: 'Withdraw',
      route: APP_ROUTES.admin.withdraw,
      description: 'Take money out of any approved account.',
    },
    {
      icon: 'transfer',
      label: 'Transfer',
      route: APP_ROUTES.admin.transfer,
      description: 'Move money between two approved accounts.',
    },
  ];
}

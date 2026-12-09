import { computed, input, output, Component } from '@angular/core';
import {
  AccountStatusBadge,
  type AccountStatus,
} from '../account-status-badge/account-status-badge';

export interface AccountCardData {
  id: string;
  type: 'INDIVIDUAL' | 'JOINT';
  status: AccountStatus;
  balanceText: string;
}

@Component({
  selector: 'app-account-card',
  standalone: true,
  imports: [AccountStatusBadge],
  templateUrl: './account-card.html',
  styleUrl: './account-card.css',
})
export class AccountCard {
  readonly account = input.required<Readonly<AccountCardData>>();
  readonly actionLabel = input<string>();
  readonly actionRequested = output<string>();

  protected readonly typeLabel = computed(() =>
    this.account().type === 'JOINT' ? 'Joint account' : 'Individual account',
  );
}

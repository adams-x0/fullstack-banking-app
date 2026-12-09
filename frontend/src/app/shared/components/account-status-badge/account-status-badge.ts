import { computed, input, Component } from '@angular/core';
export type AccountStatus = 'PENDING' | 'APPROVED' | 'DENIED' | 'CANCELLED' | 'UNKNOWN';

const labels: Record<AccountStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  DENIED: 'Denied',
  CANCELLED: 'Cancelled',
  UNKNOWN: 'Unknown status',
};

@Component({
  selector: 'app-account-status-badge',
  standalone: true,
  templateUrl: './account-status-badge.html',
  styleUrl: './account-status-badge.css',
})
export class AccountStatusBadge {
  readonly status = input.required<AccountStatus>();
  protected readonly label = computed(() => labels[this.status()] ?? labels.UNKNOWN);
}

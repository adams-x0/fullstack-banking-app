import { Component, input } from '@angular/core';
import { ROLE_LABELS } from '../../../../core/models/user-role.model';
import type { SessionUser } from '../../../../core/models/session-user.model';
import { Icon } from '../../../../shared/components/icon/icon';

@Component({
  selector: 'app-customer-profile-summary',
  standalone: true,
  imports: [Icon],
  templateUrl: './customer-profile-summary.html',
  styleUrl: './customer-profile-summary.css',
})
export class CustomerProfileSummary {
  readonly customer = input.required<SessionUser>();
  protected readonly roles = ROLE_LABELS;
}

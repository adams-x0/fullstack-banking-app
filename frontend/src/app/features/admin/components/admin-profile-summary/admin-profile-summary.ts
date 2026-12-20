import { Component, input } from '@angular/core';
import { ROLE_LABELS } from '../../../../core/models/user-role.model';
import type { SessionUser } from '../../../../core/models/session-user.model';
import { Icon } from '../../../../shared/components/icon/icon';

@Component({
  //standalone defaults to true pretty sure, no need to include
  imports: [Icon],
  selector: 'app-admin-profile-summary',
  styleUrl: '../../../customer/components/customer-profile-summary/customer-profile-summary.css', //TODO: check to see this path works //'./admin-profile-summary.css',
  templateUrl: './admin-profile-summary.html',
})
export class AdminProfileSummary {
  readonly admin = input.required<SessionUser>();
  protected readonly roles = ROLE_LABELS;
}


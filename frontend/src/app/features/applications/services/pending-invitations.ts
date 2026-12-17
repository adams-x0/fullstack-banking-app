import { computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { SessionService } from '../../../core/services/session.service';
import { InvitationService } from './invitation.service';

// Each consuming view owns its read. Changing session or leaving the view cancels it.
export function pendingInvitations() {
  const session = inject(SessionService);
  const service = inject(InvitationService);
  const customer = computed(() => {
    const user = session.user();
    return user?.role === 'CUSTOMER' ? user : undefined;
  });
  const request = rxResource({
    params: customer,
    stream: () => service.getPendingInvitations(),
  });
  return { customer, customerId: computed(() => customer()?.userId), request };
}

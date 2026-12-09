import { TestBed } from '@angular/core/testing';
import { AccountStatusBadge } from './account-status-badge';

describe('AccountStatusBadge', () => {
  it('labels each backend status and the unknown fallback', () => {
    const fixture = TestBed.createComponent(AccountStatusBadge);
    const root: HTMLElement = fixture.nativeElement;
    const labels = {
      PENDING: 'Pending',
      APPROVED: 'Approved',
      DENIED: 'Denied',
      CANCELLED: 'Cancelled',
      UNKNOWN: 'Unknown status',
    };
    for (const [status, label] of Object.entries(labels)) {
      fixture.componentRef.setInput('status', status);
      fixture.detectChanges();
      expect(root.querySelector('.badge')?.textContent).toBe(label);
    }
  });
});

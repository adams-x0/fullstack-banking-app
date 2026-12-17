import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { summarizeAccounts } from '../../dashboard-accounts';
import {
  PendingApplicationsInvitations,
  type InvitationSummary,
} from './pending-applications-invitations';

describe('PendingApplicationsInvitations', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PendingApplicationsInvitations);
    fixture.componentRef.setInput('summary', summarizeAccounts([]));
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    function show(invitations: InvitationSummary) {
      fixture.componentRef.setInput('invitations', invitations);
      fixture.detectChanges();
    }
    return { fixture, root, show };
  }
  it('lists only pending accounts with their application date and detail link', () => {
    const { fixture, root } = setup();
    fixture.componentRef.setInput(
      'summary',
      summarizeAccounts(
        (['PENDING', 'DENIED', 'APPROVED', 'CANCELLED'] as const).map((status, i) => ({
          id: String(i + 1),
          type: 'JOINT',
          status,
          appliedAt: '2026-03-10T12:00:00',
          reviewedAt: null,
          balanceCents: 0,
          ownership: { appliedByUserId: 1, reviewedByUserId: null },
        })),
      ),
    );
    fixture.detectChanges();
    expect(root.querySelector('strong')?.textContent).toBe('1');
    expect(root.querySelectorAll('a')).toHaveLength(2);
    expect(root.querySelector('a[href="/customer/applications?status=PENDING"]')).toBeTruthy();
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/customer/accounts/1');
    expect(root.textContent).toContain('Applied Mar 10, 2026');
  });
  it('links to all applications when none are pending', () => {
    const { root } = setup();
    expect(root.querySelector('a[href="/customer/applications"]')?.textContent).toContain(
      'history',
    );
  });
  it('distinguishes unavailable, empty and populated invitations', () => {
    const { root, show } = setup();
    const panel = root.querySelectorAll('section')[1];
    expect(panel.textContent).toContain("aren't available");
    expect(panel.querySelector('strong')).toBeNull();
    show({ state: 'loaded', pending: [] });
    expect(panel.textContent).toContain('No pending invitations');
    expect(panel.querySelector('strong')?.textContent).toBe('0');
    show({
      state: 'loaded',
      pending: [
        {
          accountId: 7,
          applicantUsername: 'lee',
          applicantId: 2,
          invitedAt: '2026-04-02T12:00:00',
          accountStatus: 'PENDING',
          ownershipStatus: 'INVITED',
          accountType: 'JOINT',
        },
      ],
    });
    expect(panel.textContent).toContain('Apr 2, 2026');
    expect(panel.querySelector('a')?.getAttribute('href')).toBe('/customer/invitations');
    expect(panel.querySelector('strong')?.textContent).toBe('1');
    expect(panel.textContent).toContain('lee');
  });
  it('handles independent loading and errors', () => {
    const { fixture, root, show } = setup();
    fixture.componentRef.setInput('summary', { state: 'loading' });
    show({ state: 'loading' });
    expect(root.querySelectorAll('app-loading-spinner')).toHaveLength(2);
    fixture.componentRef.setInput('summary', { state: 'error' });
    show({ state: 'error' });
    expect(root.textContent).toContain('Retry accounts');
    expect(root.querySelector('app-error-message')).toBeTruthy();
  });
});

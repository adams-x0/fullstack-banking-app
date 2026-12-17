import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { errorInterceptor } from '../../../../core/interceptors/error.interceptor';
import { SessionService } from '../../../../core/services/session.service';
import { JointInvitations } from './joint-invitations';

const url = '/api/accounts/invitations';
const invite = {
  accountId: 12,
  applicantId: 2,
  applicantUsername: 'lee',
  accountStatus: 'PENDING',
  accountType: 'JOINT',
  ownershipStatus: 'INVITED',
  invitedAt: '2026-04-02T12:00:00Z',
};
describe('JointInvitations', () => {
  let http: HttpTestingController;
  let session: SessionService;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    session = TestBed.inject(SessionService);
    session.setUser({ userId: 4, username: 'alex', role: 'CUSTOMER' });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
  });

  function setup() {
    const fixture = TestBed.createComponent(JointInvitations);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const dialog = root.querySelector('dialog')!;
    dialog.showModal = () => {
      dialog.open = true;
    };
    dialog.close = () => {
      dialog.open = false;
    };
    function click(selector: string) {
      root.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    }
    return { fixture, root, click };
  }
  it('shows a loader, handles failed reads and retries to an empty state', async () => {
    const { fixture, root, click } = setup();
    expect(root.querySelector('app-loading-spinner')).toBeTruthy();
    http.expectOne(url).flush('internal details', { status: 500, statusText: 'Failed' });
    await fixture.whenStable();
    expect(root.textContent).not.toContain('internal details');
    expect(root.querySelector('app-error-message')).toBeTruthy();
    click('button');
    http.expectOne(url).flush([]);
    await fixture.whenStable();
    expect(root.textContent).toContain('No pending invitations');
  });
  it('does not send a decision when cancelled', async () => {
    const { fixture, root, click } = setup();
    http.expectOne(url).flush([invite]);
    await fixture.whenStable();
    click('footer .btn--secondary');
    expect(root.querySelector('dialog')?.textContent).toContain('lee');
    click('dialog [autofocus]');
    expect(root.querySelector('dialog')?.open).toBe(false);
  });
  it.each(['accept', 'decline'] as const)(
    'confirms %s once, blocks other submissions and refreshes',
    async (action) => {
      const { fixture, root, click } = setup();
      http.expectOne(url).flush([invite, { ...invite, accountId: 13 }]);
      await fixture.whenStable();
      expect(root.querySelectorAll('article')).toHaveLength(2);
      click(action === 'accept' ? 'footer .btn--primary' : 'footer .btn--secondary');
      const confirm = root.querySelector<HTMLButtonElement>('dialog .confirm')!;
      confirm.click();
      confirm.click();
      fixture.detectChanges();
      expect(root.querySelectorAll('footer button:disabled')).toHaveLength(4);
      const request = http.expectOne({ method: 'POST', url: url + '/12/' + action });
      http.expectNone(url);
      request.flush({
        accountId: 12,
        userId: 4,
        accountStatus: 'PENDING',
        ownershipStatus: action === 'accept' ? 'ACCEPTED' : 'DECLINED',
        respondedAt: '2026-04-03T12:00:00Z',
      });
      fixture.detectChanges();
      http.expectOne(url).flush([{ ...invite, accountId: 13 }]);
      await fixture.whenStable();
      expect(root.querySelectorAll('article')).toHaveLength(1);
      expect(root.textContent).toContain('Joint account 13');
      expect(root.textContent).toContain(
        action === 'accept' ? 'still needs approval' : 'Invitation declined',
      );
    },
  );
  it('requires a fresh list after a conflict without replaying the write', async () => {
    const { fixture, root, click } = setup();
    http.expectOne(url).flush([invite]);
    await fixture.whenStable();
    click('footer .btn--primary');
    click('dialog .confirm');
    http.expectOne(url + '/12/accept').flush('internal', { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(root.textContent).toContain('invitation has changed');
    expect(root.querySelector('article')).toBeNull();
    click('button');
    http.expectOne(url).flush([]);
    await fixture.whenStable();
    expect(root.textContent).toContain('No pending invitations');
  });
  it('does not report another user’s decision as successful', async () => {
    const { fixture, root, click } = setup();
    http.expectOne(url).flush([invite]);
    await fixture.whenStable();
    click('footer .btn--primary');
    click('dialog .confirm');
    http.expectOne(url + '/12/accept').flush({
      accountId: 12,
      userId: 99,
      accountStatus: 'PENDING',
      ownershipStatus: 'ACCEPTED',
      respondedAt: '2026-04-03T12:00:00Z',
    });
    await fixture.whenStable();
    expect(root.querySelector('app-success-message')).toBeNull();
    expect(root.textContent).toContain('could not verify your session');
  });

  it('clears a confirmation on logout', async () => {
    const { fixture, root, click } = setup();
    http.expectOne(url).flush([invite]);
    await fixture.whenStable();
    click('footer .btn--primary');
    session.clear();
    fixture.detectChanges();
    expect(root.querySelector('dialog')).toBeNull();
    expect(root.textContent).not.toContain('lee');
  });
});

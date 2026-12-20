import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ApiError } from '../../../../core/models/api-error.model';
import type { JointAccountApplicationResponse } from '../../models/account-application.model';
import { AccountApplicationService } from '../../services/account-application.service';
import { JointApplication } from './joint-application';
import { SessionService } from '../../../../core/services/session.service';

describe('JointApplication', () => {
  const submitJointApplication = vi.fn<AccountApplicationService['submitJointApplication']>();

  let fixture: ComponentFixture<JointApplication>;
  let page: HTMLElement;

  beforeEach(() => {
    submitJointApplication.mockReset();

    TestBed.configureTestingModule({
      imports: [JointApplication],
      providers: [
        provideRouter([]),
        { provide: AccountApplicationService, useValue: { submitJointApplication } },
        {
          provide: SessionService,
          useValue: {
            user: () => ({ userId: 7, username: 'customerY', role: 'CUSTOMER' }),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(JointApplication);
    page = fixture.nativeElement;
    fixture.detectChanges();
  });

  function enterUsername(value: string): void {
    // An input event sends the typed value to Angular's reactive form control.
    const input = page.querySelector<HTMLInputElement>('#invited-username')!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
  }

  function submitForm(): void {
    page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  }

  it.each([
    ['', "Enter the invited customer's username."],
    ['   ', "Enter the invited customer's username."],
    ['a'.repeat(51), 'Use no more than 50 characters.'],
  ])('shows a field error and does not submit invalid input %j', (username, message) => {
    enterUsername(username);
    submitForm();

    expect(page.querySelector('#invited-username-error')?.textContent).toContain(message);
    expect(page.querySelector('#invited-username')?.getAttribute('aria-invalid')).toBe('true');
    expect(submitJointApplication).not.toHaveBeenCalled();
  });

  it('sends the trimmed username once and shows the account and invitation states', () => {
    const pending = new Subject<JointAccountApplicationResponse>();
    submitJointApplication.mockReturnValue(pending);

    enterUsername('  partner  ');
    submitForm();

    expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
    expect(page.querySelector('app-loading-spinner')?.textContent).toContain(
      'Submitting joint application',
    );

    // Bypass the disabled button to prove the handler also rejects duplicates.
    submitForm();
    expect(submitJointApplication).toHaveBeenCalledExactlyOnceWith({
      invitedUsername: 'partner',
    });

    pending.next({
      accountId: 43,
      accountType: 'JOINT',
      status: 'PENDING',
      balance: 0,
      applicantId: 7,
      invitedUserId: 8,
      appliedAt: '2026-12-18T14:05:00Z',
      applicantOwnershipStatus: 'ACCEPTED',
      invitedOwnershipStatus: 'INVITED',
    });
    pending.complete();
    fixture.detectChanges();

    expect(page.querySelector('[role="status"]')?.textContent).toContain('Application #43');
    expect(page.querySelector('app-account-status-badge')?.textContent).toContain('Pending');
    expect(page.textContent).toContain('waiting for the other customer to accept it');
    expect(page.textContent).toContain('An employee still reviews it');
    expect(page.querySelector('form')).toBeNull();
    expect(page.querySelector('a[href="/customer/applications"]')).not.toBeNull();
    expect(page.querySelector('a[href="/customer/dashboard"]')).not.toBeNull();
  });

  it('shows a server field error beside the username and clears it when edited', () => {
    submitJointApplication.mockReturnValue(
      throwError(
        () =>
          new ApiError(400, 'VALIDATION_FAILED', 'Check the form.', {
            invitedUsername: 'Check this field.',
          }),
      ),
    );

    enterUsername('partner');
    submitForm();

    expect(page.querySelector('#invited-username-error')?.textContent).toContain(
      'Check this field.',
    );
    expect(page.querySelector('app-error-message')).toBeNull();
    expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);

    enterUsername('another-partner');

    expect(page.querySelector('#invited-username-error')?.textContent).not.toContain(
      'Check this field.',
    );
    expect(submitJointApplication).toHaveBeenCalledTimes(1);
  });

  it('shows a page-level error for a business-rule rejection', () => {
    submitJointApplication.mockReturnValue(
      throwError(() => new ApiError(400, 'BAD_REQUEST', 'The application was rejected.')),
    );

    enterUsername('partner');
    submitForm();

    expect(page.querySelector('[role="alert"]')?.textContent).toContain(
      'The application was rejected.',
    );
    expect(page.querySelector('app-loading-spinner')).toBeNull();
    expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
    expect(submitJointApplication).toHaveBeenCalledTimes(1);
  });

  it('shows a field error and skips submission when the customer invites themselves', () => {
    // Spaces around the username should not bypass the check.
    enterUsername('  customerY  ');
    submitForm();

    expect(page.querySelector('#invited-username-error')?.textContent).toContain(
      'Enter another customer’s username. You can’t invite yourself.',
    );
    expect(page.querySelector('#invited-username')?.getAttribute('aria-invalid')).toBe('true');
    expect(submitJointApplication).not.toHaveBeenCalled();

    // Editing the username clears the message for the previous value.
    enterUsername('partner');
    expect(page.querySelector('#invited-username-error')?.textContent).not.toContain(
      'You can’t invite yourself.',
    );
  });
});

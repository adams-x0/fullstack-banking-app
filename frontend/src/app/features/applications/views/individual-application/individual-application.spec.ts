import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ApiError } from '../../../../core/models/api-error.model';
import type { IndividualAccountApplicationResponse } from '../../models/account-application.model';
import { AccountApplicationService } from '../../services/account-application.service';
import { IndividualApplication } from './individual-application';

describe('IndividualApplication', () => {
    const submitIndividualApplication =
        vi.fn<AccountApplicationService['submitIndividualApplication']>();

    let fixture: ComponentFixture<IndividualApplication>;
    let page: HTMLElement;

    beforeEach(() => {
        submitIndividualApplication.mockReset();

        TestBed.configureTestingModule({
            imports: [IndividualApplication],
            providers: [
                provideRouter([]),
                { provide: AccountApplicationService, useValue: { submitIndividualApplication } },
            ],
        });

        fixture = TestBed.createComponent(IndividualApplication);
        page = fixture.nativeElement;
        fixture.detectChanges();
    });

    function submitForm(): void {
        // Dispatch submit directly so we test the method's duplicate guard even
        // when the disabled button would prevent a second click in the browser.
        page.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
        fixture.detectChanges();
    }

    it('submits once while pending and displays the returned application on success', () => {
        const pending = new Subject<IndividualAccountApplicationResponse>();
        submitIndividualApplication.mockReturnValue(pending);

        submitForm();
        expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
        expect(page.querySelector('app-loading-spinner')?.textContent).toContain(
            'Submitting individual application',
        );

        submitForm();
        expect(submitIndividualApplication).toHaveBeenCalledExactlyOnceWith();

        pending.next({
            accountId: 42,
            accountType: 'INDIVIDUAL',
            status: 'PENDING',
            balance: 0,
            applicantId: 7,
            appliedAt: '2026-12-18T14:00:00Z',
            ownershipStatus: 'ACCEPTED',
        });
        pending.complete();
        fixture.detectChanges();

        expect(page.querySelector('[role="status"]')?.textContent).toContain('Application #42');
        expect(page.querySelector('app-account-status-badge')?.textContent).toContain('Pending');
        expect(page.querySelector('form')).toBeNull();
        expect(page.querySelector('a[href="/customer/applications"]')).not.toBeNull();
        expect(page.querySelector('a[href="/customer/dashboard"]')).not.toBeNull();
    });

    it('shows an accessible error and clears the loading state on rejection', () => {
        submitIndividualApplication.mockReturnValue(
            throwError(() => new ApiError(403, 'ACCESS_DENIED', 'This request was denied.')),
        );

        submitForm();

        expect(page.querySelector('[role="alert"]')?.textContent).toContain('This request was denied.');
        expect(page.querySelector('app-loading-spinner')).toBeNull();
        expect(page.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(false);
        expect(submitIndividualApplication).toHaveBeenCalledTimes(1);
    });
});
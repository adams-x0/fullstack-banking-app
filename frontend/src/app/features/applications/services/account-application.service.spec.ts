import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
    HttpTestingController,
    provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { csrfInterceptor } from '../../../core/interceptors/csrf.interceptor';
import {
    errorInterceptor,
    HANDLE_ERROR_INLINE,
} from '../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../core/models/api-error.model';
import type {
    IndividualAccountApplicationResponse,
    JointAccountApplicationResponse,
} from '../models/account-application.model';
import { AccountApplicationService } from './account-application.service';

const INDIVIDUAL_URL = '/api/accounts/applications/individual';
const JOINT_URL = '/api/accounts/applications/joint';
const CSRF_URL = '/api/auth/csrf';
const CSRF_HEADER = 'X-CSRF-TOKEN';
const CSRF_TOKEN = 'test-only-token';

describe('AccountApplicationService', () => {
    let service: AccountApplicationService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                // Use the production interceptor order. Register the testing backend
                // last so HttpTestingController receives requests instead of Spring.
                provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
                provideHttpClientTesting(),
            ],
        });

        service = TestBed.inject(AccountApplicationService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        // Catch any unexpected request left outstanding, including a retry.
        http.verify();
    });

    function respondWithCsrfToken(): void {
        // The CSRF interceptor fetches a token before sending the first write.
        http.expectOne({ method: 'GET', url: CSRF_URL }).flush({
            headerName: CSRF_HEADER,
            token: CSRF_TOKEN,
        });
    }

    it('submits an individual application with no body and returns the created application', () => {
        const response: IndividualAccountApplicationResponse = {
            accountId: 42,
            accountType: 'INDIVIDUAL',
            status: 'PENDING',
            balance: 0,
            applicantId: 7,
            appliedAt: '2026-12-18T14:00:00Z',
            ownershipStatus: 'ACCEPTED',
        };

        const next = vi.fn();
        service.submitIndividualApplication().subscribe({ next });

        respondWithCsrfToken();

        const post = http.expectOne({ method: 'POST', url: INDIVIDUAL_URL });
        expect(post.request.body).toBeNull();
        expect(post.request.headers.get(CSRF_HEADER)).toBe(CSRF_TOKEN);
        expect(post.request.context.get(HANDLE_ERROR_INLINE)).toBe(true);

        post.flush(response, { status: 201, statusText: 'Created' });

        expect(next).toHaveBeenCalledExactlyOnceWith(response);
    });

    it('sends only the invited username and returns the joint application', () => {
        const response: JointAccountApplicationResponse = {
            accountId: 43,
            accountType: 'JOINT',
            status: 'PENDING',
            balance: 0,
            applicantId: 7,
            invitedUserId: 8,
            appliedAt: '2026-12-18T14:05:00Z',
            applicantOwnershipStatus: 'ACCEPTED',
            invitedOwnershipStatus: 'INVITED',
        };

        const next = vi.fn();
        service.submitJointApplication({ invitedUsername: 'partner' }).subscribe({ next });

        respondWithCsrfToken();

        const post = http.expectOne({ method: 'POST', url: JOINT_URL });
        expect(post.request.body).toEqual({ invitedUsername: 'partner' });
        expect(post.request.headers.get(CSRF_HEADER)).toBe(CSRF_TOKEN);
        expect(post.request.context.get(HANDLE_ERROR_INLINE)).toBe(true);

        post.flush(response, { status: 201, statusText: 'Created' });

        expect(next).toHaveBeenCalledExactlyOnceWith(response);
    });

    it('preserves the invitedUsername field error for the form', () => {
        const next = vi.fn();
        const error = vi.fn();
        service.submitJointApplication({ invitedUsername: '' }).subscribe({ next, error });

        respondWithCsrfToken();

        http.expectOne({ method: 'POST', url: JOINT_URL }).flush(
            {
                code: 'VALIDATION_FAILED',
                message: 'Validation failed.',
                fieldErrors: { invitedUsername: "Invited customer's username is required." },
            },
            { status: 400, statusText: 'Bad Request' },
        );

        // The interceptor keeps the field key and supplies safe display text.
        expect(next).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                status: 400,
                code: 'VALIDATION_FAILED',
                fieldErrors: { invitedUsername: expect.any(String) },
            }),
        );
        http.expectNone(JOINT_URL);
    });

    it.each([
        {
            scenario: 'an expired session',
            status: 401,
            statusText: 'Unauthorized',
            code: 'AUTHENTICATION_REQUIRED',
        },
        {
            scenario: 'a rejected CSRF token',
            status: 403,
            statusText: 'Forbidden',
            code: 'ACCESS_DENIED',
        },
        {
            scenario: 'a business-rule rejection',
            status: 400,
            statusText: 'Bad Request',
            code: 'BAD_REQUEST',
        },
        {
            scenario: 'a server failure',
            status: 503,
            statusText: 'Service Unavailable',
            code: 'UNKNOWN_ERROR',
        },
    ])('reports $scenario without resubmitting the application', ({ status, statusText, code }) => {
        const next = vi.fn();
        const error = vi.fn();
        service.submitJointApplication({ invitedUsername: 'partner' }).subscribe({ next, error });

        respondWithCsrfToken();

        const post = http.expectOne({ method: 'POST', url: JOINT_URL });
        // An upstream server failure can have a plain-text body.
        const body =
            status === 503 ? 'Service unavailable' : { code, message: statusText, fieldErrors: {} };
        post.flush(body, { status, statusText });

        expect(next).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledTimes(1);
        expect(error.mock.calls[0][0]).toBeInstanceOf(ApiError);
        expect(error.mock.calls[0][0]).toMatchObject({ status, code });
        http.expectNone(JOINT_URL);
    });

    it('sends no application POST when getting the CSRF token fails', () => {
        const next = vi.fn();
        const error = vi.fn();
        service.submitIndividualApplication().subscribe({ next, error });

        http.expectOne({ method: 'GET', url: CSRF_URL }).flush(
            'Service unavailable',
            { status: 503, statusText: 'Service Unavailable' },
        );

        expect(next).not.toHaveBeenCalled();
        expect(error).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status: 503 }));
        http.expectNone((request) => request.method === 'POST');
    });
});
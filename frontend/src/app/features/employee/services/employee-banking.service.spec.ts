import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
    HttpTestingController,
    provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { csrfInterceptor } from '../../../core/interceptors/csrf.interceptor';
import { errorInterceptor } from '../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../core/models/api-error.model';
import type { AccountResponse } from '../../accounts/models/account-response.model';
import type { CustomerAccountResponse } from '../models/customer-account-response.model';
import { EmployeeBankingService } from './employee-banking.service';

const STAFF_API = '/api/v1/bank';
const CSRF_URL = '/api/auth/csrf';
const CSRF_HEADER = 'X-CSRF-TOKEN';
const CSRF_TOKEN = 'test-only-token';

describe('EmployeeBankingService', () => {
    let service: EmployeeBankingService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                // Use the same interceptor order as app.config.ts.
                provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
                // Install the testing backend last so requests are handled by the test.
                provideHttpClientTesting(),
            ],
        });

        service = TestBed.inject(EmployeeBankingService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        // Fail if a request was sent and the test never accounted for it.
        http.verify();
    });

    function respondWithCsrfToken(): void {
        // The interceptor fetches a token before sending the first staff POST.
        http.expectOne({ method: 'GET', url: CSRF_URL }).flush({
            headerName: CSRF_HEADER,
            token: CSRF_TOKEN,
        });
    }

    it('returns customer rows with multiple accounts and customers without accounts', () => {
        const customer: CustomerAccountResponse = {
            userId: 7,
            username: 'jdoe',
            firstName: 'Jane',
            lastName: 'Doe',
            email: 'jane@example.test',
            role: 'CUSTOMER',
            accountId: 42,
            accountType: 'INDIVIDUAL',
            balance: 125.5,
            status: 'APPROVED',
        };

        // Spring returns one row per account. A customer with no accepted
        // ownership still has a row, with null in the account fields.
        const rows: CustomerAccountResponse[] = [
            customer,
            {
                ...customer,
                accountId: 43,
                accountType: 'JOINT',
                balance: 0,
                status: 'PENDING',
            },
            {
                userId: 8,
                username: 'asmith',
                firstName: 'Alex',
                lastName: 'Smith',
                email: 'alex@example.test',
                role: 'CUSTOMER',
                accountId: null,
                accountType: null,
                balance: null,
                status: null,
            },
        ];

        const next = vi.fn();
        service.getCustomers().subscribe({ next });

        // The full URL must match, so a client-supplied query parameter fails this test.
        const request = http.expectOne({
            method: 'GET',
            url: `${STAFF_API}/customers`,
        });
        expect(request.request.body).toBeNull();
        http.expectNone(CSRF_URL);

        request.flush(rows);

        expect(next).toHaveBeenCalledExactlyOnceWith(rows);
    });

    it.each([
        { action: 'approve', status: 'APPROVED' },
        { action: 'deny', status: 'DENIED' },
    ] as const)('sends one $action request and returns the reviewed account', ({ action, status }) => {
        const accountId = 42;
        const response: AccountResponse = {
            accountId,
            accountType: 'INDIVIDUAL',
            balance: 0,
            status,
            appliedAt: '2026-12-18T14:00:00Z',
            reviewedAt: '2026-12-18T15:00:00Z',
            appliedBy: 7,
            reviewedBy: 12,
        };

        const next = vi.fn();
        const review =
            action === 'approve' ? service.approveAccount(accountId) : service.denyAccount(accountId);
        review.subscribe({ next });

        respondWithCsrfToken();

        const url = `${STAFF_API}/accounts/${accountId}/${action}`;
        const request = http.expectOne({ method: 'POST', url });

        // The account ID belongs in the URL. Spring gets the reviewer from the
        // authenticated session, so the frontend sends a null body.
        expect(request.request.body).toBeNull();
        expect(request.request.headers.get(CSRF_HEADER)).toBe(CSRF_TOKEN);

        request.flush(response);

        expect(next).toHaveBeenCalledExactlyOnceWith(response);
        http.expectNone(url);
    });

    it.each(['approve', 'deny'] as const)(
        'passes a failed %s response to the caller without retrying',
        (action) => {
            const accountId = 42;
            const url = `${STAFF_API}/accounts/${accountId}/${action}`;
            const next = vi.fn();
            const error = vi.fn();
            const review =
                action === 'approve' ? service.approveAccount(accountId) : service.denyAccount(accountId);
            review.subscribe({ next, error });

            respondWithCsrfToken();

            http.expectOne({ method: 'POST', url }).flush(
                { message: 'Service unavailable' },
                { status: 503, statusText: 'Service Unavailable' },
            );

            // A failed review reaches the caller through the shared error interceptor.
            // The service must never decide to submit the review again automatically.
            expect(next).not.toHaveBeenCalled();
            expect(error).toHaveBeenCalledTimes(1);
            expect(error.mock.calls[0][0]).toBeInstanceOf(ApiError);
            expect(error.mock.calls[0][0]).toMatchObject({ status: 503 });
            http.expectNone(url);
        },
    );
});
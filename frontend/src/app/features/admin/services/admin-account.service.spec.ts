import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import {
  errorInterceptor,
  HANDLE_ERROR_INLINE,
} from '../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../core/models/api-error.model';
import type { AccountResponse } from '../../accounts/models/account-response.model';
import { ADMIN_ACCOUNT_MESSAGES, AdminAccountService } from './admin-account.service';

function response(changes: Partial<AccountResponse> = {}): AccountResponse {
  return {
    accountId: 1001,
    accountType: 'INDIVIDUAL',
    balance: 0,
    status: 'APPROVED',
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    appliedBy: 42,
    reviewedBy: 3,
    ...changes,
  } as AccountResponse;
}

describe('AdminAccountService', () => {
  let service: AdminAccountService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AdminAccountService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function failure(promise: Promise<unknown>): Promise<ApiError> {
    try {
      await promise;
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      return error as ApiError;
    }
    throw new Error('Expected the call to fail');
  }

  describe('getAccounts', () => {
    it('reads every account from the admin endpoint, whoever owns it', async () => {
      const result = firstValueFrom(service.getAccounts({ handleErrorInline: true }));
      const request = http.expectOne('/api/v1/bank/accounts');
      expect(request.request.method).toBe('GET');
      expect(request.request.context.get(HANDLE_ERROR_INLINE)).toBe(true);
      request.flush([
        response(),
        response({ accountId: 2002, accountType: 'JOINT', appliedBy: 77, balance: 25 }),
        response({ accountId: 0 }),
        response({ accountId: 1001 }),
      ]);
      const accounts = await result;
      expect(accounts.map((account) => account.id)).toEqual(['1001', '2002']);
      expect(accounts[1]).toMatchObject({ type: 'JOINT', balanceCents: 2500 });
      expect(accounts[1].ownership.appliedByUserId).toBe(77);
    });

    it('distinguishes an unreadable list from an empty list', async () => {
      const result = firstValueFrom(service.getAccounts());
      const request = http.expectOne('/api/v1/bank/accounts');
      expect(request.request.context.get(HANDLE_ERROR_INLINE)).toBe(false);
      request.flush({ unexpected: true });
      expect((await failure(result)).code).toBe('INVALID_RESPONSE');
    });
  });

  describe('getAccount', () => {
    it('reads one account by ID', async () => {
      const result = firstValueFrom(service.getAccount('1001'));
      http.expectOne({ method: 'GET', url: '/api/v1/bank/accounts/1001' }).flush(response());
      expect(await result).toMatchObject({ id: '1001', status: 'APPROVED', balanceCents: 0 });
    });

    it.each(['', '0', '-1', 'abc', '1.5', '99999999999999999999'])(
      'rejects the ID %j without sending a request',
      async (id) => {
        const error = await failure(firstValueFrom(service.getAccount(id)));
        expect(error.status).toBe(400);
        expect(error.message).toBe(ADMIN_ACCOUNT_MESSAGES.invalidId);
        http.expectNone(() => true);
      },
    );

    it('keeps the 404 status so the page can say the account does not exist', async () => {
      const result = firstValueFrom(service.getAccount('404'));
      http
        .expectOne('/api/v1/bank/accounts/404')
        .flush({ message: 'Account not found' }, { status: 404, statusText: 'Not Found' });
      expect((await failure(result)).status).toBe(404);
    });

    it('rejects a record for a different account', async () => {
      const result = firstValueFrom(service.getAccount('1001'));
      http.expectOne('/api/v1/bank/accounts/1001').flush(response({ accountId: 2002 }));
      const error = await failure(result);
      expect(error.code).toBe('INVALID_RESPONSE');
      expect(error.message).toBe(ADMIN_ACCOUNT_MESSAGES.invalidResponse);
    });
  });

  describe('cancelAccount', () => {
    it('sends one POST with no body and returns the status the server saved', async () => {
      const result = firstValueFrom(service.cancelAccount('1001', { handleErrorInline: true }));
      const request = http.expectOne('/api/v1/bank/accounts/1001/cancel');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toBeNull();
      expect(request.request.context.get(HANDLE_ERROR_INLINE)).toBe(true);
      request.flush(response({ status: 'CANCELLED' }));
      const account = await result;
      expect(account.status).toBe('CANCELLED');
      // The original review details are kept.
      expect(account.reviewedAt).toBe('2026-12-02T09:00:00Z');
      expect(account.ownership.reviewedByUserId).toBe(3);
    });

    it('shows whatever status the server actually returned', async () => {
      const result = firstValueFrom(service.cancelAccount('1001'));
      http.expectOne('/api/v1/bank/accounts/1001/cancel').flush(response({ status: 'APPROVED' }));
      expect((await result).status).toBe('APPROVED');
    });

    it('rejects an invalid ID without sending anything', async () => {
      const error = await failure(firstValueFrom(service.cancelAccount('nope')));
      expect(error.status).toBe(400);
      http.expectNone(() => true);
    });

    it.each([
      [400, 'Only pending or approved accounts with zero balance can be cancelled'],
      [403, 'Forbidden'],
      [404, 'Account not found'],
    ])('passes a %i refusal on, once, without retrying', async (status, message) => {
      const result = firstValueFrom(service.cancelAccount('1001'));
      http
        .expectOne('/api/v1/bank/accounts/1001/cancel')
        .flush({ message }, { status, statusText: 'Error' });
      expect((await failure(result)).status).toBe(status);
      http.expectNone('/api/v1/bank/accounts/1001/cancel');
    });

    it('marks an unreadable success as INVALID_RESPONSE so the page refreshes first', async () => {
      const result = firstValueFrom(service.cancelAccount('1001'));
      http.expectOne('/api/v1/bank/accounts/1001/cancel').flush(null);
      const error = await failure(result);
      expect(error.code).toBe('INVALID_RESPONSE');
      expect(error.message).toBe(ADMIN_ACCOUNT_MESSAGES.cancelUnreadable);
    });
  });
});

import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Observable } from 'rxjs';
import { csrfInterceptor } from '../../../core/interceptors/csrf.interceptor';
import { errorInterceptor } from '../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../core/models/api-error.model';
import { NotificationService } from '../../../core/services/notification.service';
import { SessionService } from '../../../core/services/session.service';
import type { Account } from '../../accounts/models/account.model';
import type { AccountResponse } from '../../accounts/models/account-response.model';
import {
  isOutcomeUnknown,
  TRANSACTION_MESSAGES as MESSAGES,
} from '../utils/transaction-validation.utils';
import { AdminService } from '../../admin/services/admin-service';
import { AdminTransactionService } from './admin-transaction.service';

function response(changes: Partial<AccountResponse> = {}): AccountResponse {
  return {
    accountId: 1001,
    accountType: 'INDIVIDUAL',
    balance: 225.5,
    status: 'APPROVED',
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    // Owned by a customer, not by the admin making the request.
    appliedBy: 42,
    reviewedBy: 3,
    ...changes,
  };
}

function backendError(code: string, message: string) {
  return { code, message, fieldErrors: {} };
}

describe('AdminTransactionService', () => {
  let service: AdminTransactionService;
  let requests: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        // The same interceptors, in the same order, as app.config.ts.
        provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', children: [] }]),
      ],
    });
    service = TestBed.inject(AdminTransactionService);
    requests = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionService).setUser({ userId: 1, username: 'admin', role: 'ADMIN' });
  });

  // Fails the test if any request was sent that the test did not answer: this also proves
  // that nothing is retried and that no customer endpoint is called.
  afterEach(() => requests.verify());

  function run(call: Observable<Account>) {
    const outcome: { account?: Account; error?: unknown } = {};
    call.subscribe({
      next: (account) => (outcome.account = account),
      error: (error: unknown) => (outcome.error = error),
    });
    return outcome;
  }

  /** Answers the CSRF token request, then returns the one money request that follows. */
  function expectPost(url: string) {
    requests.expectOne('/api/auth/csrf').flush({ headerName: 'X-XSRF-TOKEN', token: 'token-1' });
    const request = requests.expectOne(url);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('X-XSRF-TOKEN')).toBe('token-1');
    return request;
  }

  describe('getAccounts', () => {
    it('reads every account from GET /api/v1/bank/accounts, whoever owns it', () => {
      let result: Account[] | undefined;
      service.getAccounts().subscribe((accounts) => (result = accounts));
      const request = requests.expectOne('/api/v1/bank/accounts');
      expect(request.request.method).toBe('GET');
      request.flush([
        response(),
        response({ accountId: 2002, accountType: 'JOINT', appliedBy: 77, status: 'PENDING' }),
        response({ accountId: 2002, accountType: 'JOINT', appliedBy: 77, status: 'PENDING' }),
        response({ accountId: 0 }),
        response({ accountId: 3003, accountType: 'SAVINGS' }),
      ]);
      expect(result?.map((account) => [account.id, account.status, account.balanceCents])).toEqual([
        ['1001', 'APPROVED', 22550],
        ['2002', 'PENDING', 22550],
      ]);
    });

    it('rejects an entirely unreadable account collection', () => {
      let error: unknown;
      service.getAccounts().subscribe({ error: (e) => (error = e) });
      requests.expectOne('/api/v1/bank/accounts').flush([{ unexpected: true }]);
      expect(error).toMatchObject({ code: 'INVALID_RESPONSE' });
    });

    it('can leave the shared banner to the page', () => {
      let error: unknown;
      service.getAccounts({ handleErrorInline: true }).subscribe({ error: (e) => (error = e) });
      requests
        .expectOne('/api/v1/bank/accounts')
        .flush(backendError('ACCESS_DENIED', 'x'), { status: 403, statusText: 'Forbidden' });
      expect(error).toMatchObject({ status: 403 });
      expect(TestBed.inject(NotificationService).error()).toBeNull();
    });
  });

  describe('admin endpoints, methods and payloads', () => {
    it('deposits with POST /api/v1/bank/accounts/{id}/deposit and { amount }', () => {
      const outcome = run(service.deposit({ accountId: '1001', amountCents: 10000 }));
      const request = expectPost('/api/v1/bank/accounts/1001/deposit');
      expect(request.request.body).toEqual({ amount: 100 });
      request.flush(response({ balance: 225.5 }));
      expect(outcome.account).toMatchObject({ id: '1001', balanceCents: 22550 });
    });

    it('withdraws with POST /api/v1/bank/accounts/{id}/withdraw and { amount }', () => {
      const outcome = run(service.withdraw({ accountId: '1001', amountCents: 2550 }));
      const request = expectPost('/api/v1/bank/accounts/1001/withdraw');
      expect(request.request.body).toEqual({ amount: 25.5 });
      request.flush(response({ balance: 200 }));
      expect(outcome.account?.balanceCents).toBe(20000);
    });

    it('transfers with POST /api/v1/bank/accounts/transfer and returns the source account', () => {
      const outcome = run(
        service.transfer({ sourceAccountId: '1001', destinationAccountId: '2002', amountCents: 1 }),
      );
      const request = expectPost('/api/v1/bank/accounts/transfer');
      expect(request.request.body).toEqual({
        sourceAccountId: 1001,
        destinationAccountId: 2002,
        amount: 0.01,
      });
      request.flush(response({ accountId: 1001, balance: 225.49 }));
      expect(outcome.account).toMatchObject({ id: '1001', balanceCents: 22549 });
    });
  });

  it('sends the alexnew transfer body through the validated admin client', () => {
    const outcome = run(TestBed.inject(AdminService).adminTransfer(1001, '2002', 0.29));
    const request = expectPost('/api/v1/bank/accounts/transfer');
    expect(request.request.body).toEqual({
      sourceAccountId: 1001,
      destinationAccountId: 2002,
      amount: 0.29,
    });
    request.flush(response());
    expect(outcome.account?.id).toBe('1001');
  });

  describe('checks before sending', () => {
    it.each([
      ['a zero amount', '1001', 0, MESSAGES.amountNotPositive],
      ['a fraction of a cent', '1001', 0.5, MESSAGES.amountFractionalCents],
      ['an invalid account', 'abc', 100, MESSAGES.accountRequired],
    ])('rejects %s without sending anything', (_label, accountId, amountCents, message) => {
      for (const call of [service.deposit, service.withdraw]) {
        const outcome = run(call.call(service, { accountId, amountCents }));
        expect(outcome.error).toMatchObject({ status: 400, message });
      }
    });

    it('rejects a transfer between the same account without sending anything', () => {
      const outcome = run(
        service.transfer({
          sourceAccountId: '1001',
          destinationAccountId: '1001',
          amountCents: 100,
        }),
      );
      expect(outcome.error).toMatchObject({ status: 400, message: MESSAGES.sameAccount });
    });
  });

  describe('failures (sent once, never retried)', () => {
    it.each([
      [400, 'BAD_REQUEST', false],
      [403, 'ACCESS_DENIED', false],
      [404, 'RESOURCE_NOT_FOUND', false],
      [500, 'DATABASE_ERROR', true],
    ])('passes on a %i once, outcome unknown: %s', (status, code, unknown) => {
      const outcome = run(
        service.transfer({
          sourceAccountId: '1001',
          destinationAccountId: '2002',
          amountCents: 100,
        }),
      );
      expectPost('/api/v1/bank/accounts/transfer').flush(backendError(code, 'x'), {
        status,
        statusText: 'Error',
      });
      expect(outcome.error).toBeInstanceOf(ApiError);
      expect(outcome.error).toMatchObject({ status, code });
      expect(isOutcomeUnknown(outcome.error)).toBe(unknown);
    });

    it('marks a network failure as an unknown outcome', () => {
      const outcome = run(service.deposit({ accountId: '1001', amountCents: 100 }));
      expectPost('/api/v1/bank/accounts/1001/deposit').error(new ProgressEvent('error'));
      expect(isOutcomeUnknown(outcome.error)).toBe(true);
    });

    it('treats a success for a different account as an unknown outcome', () => {
      const outcome = run(service.deposit({ accountId: '1001', amountCents: 100 }));
      expectPost('/api/v1/bank/accounts/1001/deposit').flush(response({ accountId: 9999 }));
      expect(outcome.account).toBeUndefined();
      expect(outcome.error).toMatchObject({ code: 'INVALID_RESPONSE' });
    });
  });
});

import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { Observable } from 'rxjs';
import { customerIdentityInterceptor } from '../../../core/interceptors/customer-identity.interceptor';
import { csrfInterceptor } from '../../../core/interceptors/csrf.interceptor';
import { errorInterceptor } from '../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../core/models/api-error.model';
import { NotificationService } from '../../../core/services/notification.service';
import { SessionService } from '../../../core/services/session.service';
import type { Account } from '../../accounts/models/account.model';
import type { AccountResponse } from '../../accounts/models/account-response.model';
import {
  isOutcomeUnknown,
  MAX_AMOUNT_CENTS,
  TRANSACTION_MESSAGES as MESSAGES,
} from '../utils/transaction-validation.utils';
import { TransactionService } from './transaction.service';

function response(changes: Partial<AccountResponse> = {}): AccountResponse {
  return {
    accountId: 1001,
    accountType: 'INDIVIDUAL',
    balance: 225.5,
    status: 'APPROVED',
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    appliedBy: 7,
    reviewedBy: 3,
    ...changes,
  };
}

function backendError(code: string, message: string) {
  return { code, message, fieldErrors: {} };
}

describe('TransactionService', () => {
  let service: TransactionService;
  let requests: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        // The same interceptors, in the same order, as app.config.ts.
        provideHttpClient(withInterceptors([errorInterceptor, customerIdentityInterceptor, csrfInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', children: [] }]),
      ],
    });
    service = TestBed.inject(TransactionService);
    requests = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionService).setUser({ userId: 7, username: 'jdoe', role: 'CUSTOMER' });
  });

  // Fails the test if any request was sent that the test did not answer: this is
  // also what proves that nothing is retried.
  afterEach(() => requests.verify());

  /** Subscribes and records the result or the error. */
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

  describe('routes, methods and payloads', () => {
    it('deposits with POST /api/accounts/{id}/deposit and { amount }', () => {
      const outcome = run(service.deposit({ accountId: '1001', amountCents: 10000 }));
      const request = expectPost('/api/accounts/1001/deposit');
      expect(request.request.body).toEqual({ amount: 100 });
      request.flush(response({ balance: 225.5 }));
      expect(outcome.account).toMatchObject({
        id: '1001',
        balanceCents: 22550,
        status: 'APPROVED',
      });
    });

    it('withdraws with POST /api/accounts/{id}/withdraw and { amount }', () => {
      const outcome = run(service.withdraw({ accountId: '1001', amountCents: 2550 }));
      const request = expectPost('/api/accounts/1001/withdraw');
      expect(request.request.body).toEqual({ amount: 25.5 });
      request.flush(response({ balance: 200 }));
      expect(outcome.account?.balanceCents).toBe(20000);
    });

    it('transfers with POST /api/accounts/transfer and returns the source account', () => {
      const outcome = run(
        service.transfer({ sourceAccountId: '1001', destinationAccountId: '2002', amountCents: 1 }),
      );
      const request = expectPost('/api/accounts/transfer');
      expect(request.request.body).toEqual({
        sourceAccountId: 1001,
        destinationAccountId: 2002,
        amount: 0.01,
      });
      request.flush(response({ accountId: 1001, balance: 225.49 }));
      expect(outcome.account).toMatchObject({ id: '1001', balanceCents: 22549 });
    });

    it.each([
      [1, '0.01'],
      [1999, '19.99'],
      [10, '0.1'],
      [MAX_AMOUNT_CENTS, '9999999999999.99'],
    ])('sends %i cents as the exact decimal %s', (amountCents, json) => {
      run(service.deposit({ accountId: '1001', amountCents }));
      const request = expectPost('/api/accounts/1001/deposit');
      expect(JSON.stringify(request.request.body)).toBe(`{"amount":${json}}`);
      request.flush(response());
    });

    it('sends nothing until subscribed, so a call alone never moves money', () => {
      service.deposit({ accountId: '1001', amountCents: 100 });
      requests.expectNone('/api/auth/csrf');
      requests.expectNone('/api/accounts/1001/deposit');
    });
  });

  describe('checks before sending', () => {
    it.each([
      ['a non-numeric account', 'abc', 100, MESSAGES.accountRequired],
      ['an empty account', '', 100, MESSAGES.accountRequired],
      ['a zero amount', '1001', 0, MESSAGES.amountNotPositive],
      ['a negative amount', '1001', -500, MESSAGES.amountNotPositive],
      ['a fraction of a cent', '1001', 12.5, MESSAGES.amountFractionalCents],
      ['an amount that is not a number', '1001', NaN, MESSAGES.amountInvalid],
      ['an amount over the limit', '1001', MAX_AMOUNT_CENTS + 1, MESSAGES.amountTooLarge],
    ])('rejects %s without sending anything', (_label, accountId, amountCents, message) => {
      for (const call of [service.deposit, service.withdraw]) {
        const outcome = run(call.call(service, { accountId, amountCents }));
        expect(outcome.error).toBeInstanceOf(ApiError);
        expect(outcome.error).toMatchObject({ status: 400, message });
      }
    });

    it.each([
      ['the same account', '1001', '1001', 500, MESSAGES.sameAccount],
      ['an invalid source', 'x', '2002', 500, MESSAGES.accountRequired],
      ['an invalid destination', '1001', '0', 500, MESSAGES.accountRequired],
      ['a zero amount', '1001', '2002', 0, MESSAGES.amountNotPositive],
    ])(
      'rejects a transfer with %s without sending anything',
      (_label, source, destination, amountCents, message) => {
        const outcome = run(
          service.transfer({
            sourceAccountId: source,
            destinationAccountId: destination,
            amountCents,
          }),
        );
        expect(outcome.error).toMatchObject({ status: 400, message });
      },
    );
  });

  describe('failures (sent once, never retried)', () => {
    it('passes on a business refusal such as insufficient funds, with safe text, as a known outcome', () => {
      const outcome = run(service.withdraw({ accountId: '1001', amountCents: 999999 }));
      expectPost('/api/accounts/1001/withdraw').flush(
        backendError('BAD_REQUEST', 'Insufficient funds.'),
        {
          status: 400,
          statusText: 'Bad Request',
        },
      );
      expect(outcome.error).toBeInstanceOf(ApiError);
      expect(outcome.error).toMatchObject({ status: 400, code: 'BAD_REQUEST' });
      // The server's own text is never shown; the shared banner shows ours.
      expect((outcome.error as ApiError).message).not.toContain('Insufficient');
      expect(TestBed.inject(NotificationService).error()).toBe((outcome.error as ApiError).message);
      expect(isOutcomeUnknown(outcome.error)).toBe(false);
    });

    it('leaves the shared banner hidden when the page shows the error itself', () => {
      const outcome = run(
        service.withdraw({ accountId: '1001', amountCents: 100 }, { handleErrorInline: true }),
      );
      expectPost('/api/accounts/1001/withdraw').flush(backendError('BAD_REQUEST', 'x'), {
        status: 400,
        statusText: 'Bad Request',
      });
      expect(outcome.error).toMatchObject({ status: 400 });
      expect(TestBed.inject(NotificationService).error()).toBeNull();
    });

    it('reports 404 for an account that does not exist or is not theirs', () => {
      const outcome = run(service.deposit({ accountId: '4040', amountCents: 100 }));
      expectPost('/api/accounts/4040/deposit').flush(
        backendError('RESOURCE_NOT_FOUND', 'Account not found.'),
        { status: 404, statusText: 'Not Found' },
      );
      expect(outcome.error).toMatchObject({ status: 404, code: 'RESOURCE_NOT_FOUND' });
      expect(isOutcomeUnknown(outcome.error)).toBe(false);
    });

    it('does not retry when the CSRF token is refused (403)', () => {
      const outcome = run(service.deposit({ accountId: '1001', amountCents: 100 }));
      expectPost('/api/accounts/1001/deposit').flush(backendError('ACCESS_DENIED', 'Forbidden'), {
        status: 403,
        statusText: 'Forbidden',
      });
      expect(outcome.error).toMatchObject({ status: 403 });
      requests.expectOne('/api/auth/me').flush({ userId: 7, username: 'jdoe', role: 'CUSTOMER' });
      requests.expectNone('/api/accounts/1001/deposit');
    });

    it('marks a server error as an unknown outcome and does not retry', () => {
      const outcome = run(
        service.transfer({
          sourceAccountId: '1001',
          destinationAccountId: '2002',
          amountCents: 100,
        }),
      );
      expectPost('/api/accounts/transfer').flush(backendError('DATABASE_ERROR', 'x'), {
        status: 500,
        statusText: 'Server Error',
      });
      expect(outcome.error).toMatchObject({ status: 500 });
      expect(isOutcomeUnknown(outcome.error)).toBe(true);
    });

    it('marks a network failure as an unknown outcome and does not retry', () => {
      const outcome = run(service.withdraw({ accountId: '1001', amountCents: 100 }));
      expectPost('/api/accounts/1001/withdraw').error(new ProgressEvent('error'));
      expect(outcome.error).toMatchObject({ status: 0 });
      expect(isOutcomeUnknown(outcome.error)).toBe(true);
    });

    it('marks a 200 whose body cannot be parsed as an unknown outcome and does not retry', () => {
      const outcome = run(service.deposit({ accountId: '1001', amountCents: 100 }));
      // Angular reports a 200 with invalid JSON as an error that keeps status 200.
      expectPost('/api/accounts/1001/deposit').error(new ProgressEvent('error'), {
        status: 200,
        statusText: 'OK',
      });
      expect(outcome.account).toBeUndefined();
      expect(outcome.error).toBeInstanceOf(ApiError);
      expect(outcome.error).toMatchObject({ status: 200 });
      expect((outcome.error as ApiError).code).not.toBe('INVALID_RESPONSE');
      expect(isOutcomeUnknown(outcome.error)).toBe(true);
    });

    it.each([
      ['an unreadable body', {}],
      ['a missing balance', response({balance:null})],
      ['an ineligible account', response({status:'PENDING'})],
      ['a negative balance', response({balance:-5})],
      ['a different account', response({ accountId: 9999 })],
    ])('treats a success with %s as an unknown outcome, not as success', (_label, body) => {
      const outcome = run(service.deposit({ accountId: '1001', amountCents: 100 }));
      expectPost('/api/accounts/1001/deposit').flush(body);
      expect(outcome.account).toBeUndefined();
      expect(outcome.error).toMatchObject({
        code: 'INVALID_RESPONSE',
        message: MESSAGES.invalidResponse,
      });
      expect(isOutcomeUnknown(outcome.error)).toBe(true);
    });
  });
});

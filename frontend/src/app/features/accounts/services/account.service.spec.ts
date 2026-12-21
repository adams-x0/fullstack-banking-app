import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { errorInterceptor } from '../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../core/models/api-error.model';
import { SessionService } from '../../../core/services/session.service';
import type { Account } from '../models/account.model';
import type { AccountResponse } from '../models/account-response.model';
import { AccountService } from './account.service';

function response(changes: Partial<AccountResponse> = {}): AccountResponse {
  return {
    accountId: 1001,
    accountType: 'INDIVIDUAL',
    balance: 125.5,
    status: 'APPROVED',
    appliedAt: '2026-12-01T10:00:00Z',
    reviewedAt: '2026-12-02T09:00:00Z',
    appliedBy: 7,
    reviewedBy: 3,
    ...changes,
  };
}

describe('AccountService', () => {
  let service: AccountService;
  let requests: HttpTestingController;
  let session: SessionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        // The real error interceptor, so errors arrive exactly as in the app.
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 'login', children: [] }]),
      ],
    });
    service = TestBed.inject(AccountService);
    requests = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
    session.setUser({ userId: 7, username: 'jdoe', role: 'CUSTOMER' });
  });

  // Fails the test if a request was made that the test did not expect.
  afterEach(() => requests.verify());

  describe('getAccounts', () => {
    it('calls GET /api/accounts and returns clean accounts', () => {
      let result: Account[] | undefined;
      service.getAccounts().subscribe((accounts) => (result = accounts));

      const request = requests.expectOne('/api/accounts');
      expect(request.request.method).toBe('GET');
      request.flush([
        response(),
        response({ accountId: 1002, accountType: 'JOINT', balance: 0, status: 'PENDING' }),
      ]);

      expect(result?.map((account) => account.id)).toEqual(['1001', '1002']);
      expect(result?.[1]).toMatchObject({ type: 'JOINT', status: 'PENDING', balanceCents: 0 });
    });

    it('returns an empty list when the customer has no accounts', () => {
      let result: Account[] | undefined;
      service.getAccounts().subscribe((accounts) => (result = accounts));
      requests.expectOne('/api/accounts').flush([]);
      expect(result).toEqual([]);
    });

    it('leaves out records it cannot show safely', () => {
      let result: Account[] | undefined;
      service.getAccounts().subscribe((accounts) => (result = accounts));
      requests
        .expectOne('/api/accounts')
        .flush([response(), response({ accountId: 1003, accountType: 'SAVINGS' })]);
      expect(result?.map((account) => account.id)).toEqual(['1001']);
    });
  });

  describe('getAccountById', () => {
    it('calls GET /api/accounts/{id} and returns the account', () => {
      let result: Account | undefined;
      service.getAccountById('42').subscribe((account) => (result = account));

      const request = requests.expectOne('/api/accounts/42');
      expect(request.request.method).toBe('GET');
      request.flush(response({ accountId: 42 }));

      expect(result?.id).toBe('42');
    });

    it('rejects an invalid ID without calling the server', () => {
      for (const id of ['0', '-5', 'abc', '../admin', '']) {
        let error: unknown;
        service.getAccountById(id).subscribe({ error: (e) => (error = e) });
        expect(error).toBeInstanceOf(ApiError);
        expect((error as ApiError).status).toBe(400);
      }
      requests.expectNone(() => true);
    });

    it('fails clearly when the server sends an account it cannot read', () => {
      let error: unknown;
      service.getAccountById('42').subscribe({ error: (e) => (error = e) });
      requests.expectOne('/api/accounts/42').flush(response({ accountType: 'SAVINGS' }));
      expect((error as ApiError).code).toBe('INVALID_RESPONSE');
    });
  });

  describe('errors (handled by the shared error interceptor)', () => {
    it.each([
      [401, 'AUTHENTICATION_REQUIRED'],
      [403, 'ACCESS_DENIED'],
      // The backend sends 404 both for "no such account" and "not your account".
      [404, 'RESOURCE_NOT_FOUND'],
      [500, 'DATABASE_ERROR'],
    ])('passes HTTP %i on as an ApiError', (status, code) => {
      let error: unknown;
      service.getAccountById('42').subscribe({ error: (e) => (error = e) });
      requests
        .expectOne('/api/accounts/42')
        .flush({ code, message: 'Server text', fieldErrors: {} }, { status, statusText: 'Error' });

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBe(status);
      expect((error as ApiError).code).toBe(code);
      if (status === 403) {
        expect(session.user()).toBeNull();
        requests.expectOne('/api/auth/me').flush({ userId: 7, username: 'jdoe', role: 'CUSTOMER' });
      }
    });

    it('passes a network failure on as an ApiError with status 0', () => {
      let error: unknown;
      service.getAccounts().subscribe({ error: (e) => (error = e) });
      requests.expectOne('/api/accounts').error(new ProgressEvent('error'));
      expect((error as ApiError).status).toBe(0);
    });
  });

  describe('session safety', () => {
    it('drops a response that arrives after a different user signed in', () => {
      let result: Account[] | undefined;
      service.getAccounts().subscribe((accounts) => (result = accounts));

      session.setUser({ userId: 8, username: 'other', role: 'CUSTOMER' });
      requests.expectOne('/api/accounts').flush([response()]);

      expect(result).toBeUndefined();
    });

    it('does not send a delayed account request after logout', () => {
      const pending = service.getAccounts();
      session.clear();
      pending.subscribe();
      requests.expectNone('/api/accounts');
    });

    it('ignores the previous login even when the same customer returns', () => {
      let result: Account[] | undefined;
      service.getAccounts().subscribe((rows) => (result = rows));
      session.clear();
      session.setUser({ userId: 7, username: 'jdoe', role: 'CUSTOMER' });
      requests.expectOne('/api/accounts').flush([response()]);
      expect(result).toBeUndefined();
      expect(service.eligibleTransactions()).toEqual([]);
    });

    it('only shares current eligibility and counts a duplicate account once', () => {
      let result: Account[] | undefined;
      service.getAccounts().subscribe((rows) => (result = rows));
      requests.expectOne('/api/accounts').flush([response(), response({ balance: 2 })]);
      expect(result).toHaveLength(1);
      expect(result?.[0].balanceCents).toBe(200);
      expect(service.eligibleTransactions()).toEqual(['DEPOSIT', 'WITHDRAW', 'TRANSFER']);
      session.clear();
      expect(service.eligibleTransactions()).toEqual([]);
    });

    it('does not offer actions for mismatched details', () => {
      let error: unknown;
      service.getAccountById('42').subscribe({ error: (e) => (error = e) });
      requests.expectOne('/api/accounts/42').flush(response({ accountId: 43 }));
      expect(error).toMatchObject({ code: 'INVALID_RESPONSE' });
      expect(service.eligibleTransactions()).toEqual([]);
    });

    it('drops a response that arrives after logout', () => {
      let result: Account | undefined;
      service.getAccountById('42').subscribe((account) => (result = account));

      session.clear();
      requests.expectOne('/api/accounts/42').flush(response({ accountId: 42 }));

      expect(result).toBeUndefined();
    });

    it('does not keep account data in browser storage', () => {
      localStorage.clear();
      sessionStorage.clear();
      service.getAccounts().subscribe();
      requests.expectOne('/api/accounts').flush([response()]);
      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);
    });
  });
});

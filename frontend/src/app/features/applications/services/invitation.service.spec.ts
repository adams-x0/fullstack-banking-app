import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { csrfInterceptor } from '../../../core/interceptors/csrf.interceptor';
import {
  errorInterceptor,
  HANDLE_ERROR_INLINE,
} from '../../../core/interceptors/error.interceptor';
import { InvitationService } from './invitation.service';

const url = '/api/accounts/invitations';
describe('InvitationService', () => {
  let service: InvitationService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(InvitationService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads invitations without a client-supplied user ID', () => {
    const next = vi.fn();
    service.getPendingInvitations().subscribe(next);
    const request = http.expectOne({ method: 'GET', url });
    expect(request.request.context.get(HANDLE_ERROR_INLINE)).toBe(true);
    request.flush([]);
    expect(next).toHaveBeenCalledWith([]);
  });
  it('does not turn an unexpected response into an empty list', () => {
    const error = vi.fn();
    service.getPendingInvitations().subscribe({ error });
    http.expectOne(url).flush({ message: 'internal' });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ code: 'INVALID_RESPONSE' }));
  });
  it.each(['accept', 'decline'] as const)(
    'uses the CSRF interceptor for %s with a null body',
    (action) => {
      const next = vi.fn();
      service.respond(12, action).subscribe(next);
      http.expectOne('/api/auth/csrf').flush({ headerName: 'X-CSRF-TOKEN', token: 'test-only' });
      const request = http.expectOne({ method: 'POST', url: url + '/12/' + action });
      expect(request.request.body).toBeNull();
      expect(request.request.headers.get('X-CSRF-TOKEN')).toBe('test-only');
      const result = {
        accountId: 12,
        userId: 4,
        accountStatus: 'PENDING',
        ownershipStatus: action === 'accept' ? 'ACCEPTED' : 'DECLINED',
        respondedAt: '2026-02-03T10:00:00Z',
      };
      request.flush(result);
      expect(next).toHaveBeenCalledWith(result);
    },
  );
  it('rejects an unsafe account identifier before making requests', () => {
    const error = vi.fn();
    service.respond(2 ** 53, 'accept').subscribe({ error });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }));
  });
  it('rejects a mismatched response instead of claiming success', () => {
    const error = vi.fn();
    service.respond(12, 'accept').subscribe({ error });
    http.expectOne('/api/auth/csrf').flush({ headerName: 'X-CSRF-TOKEN', token: 'test-only' });
    http.expectOne(url + '/12/accept').flush({
      accountId: 13,
      ownershipStatus: 'ACCEPTED',
      userId: 4,
      accountStatus: 'PENDING',
      respondedAt: '2026-02-03T10:00:00Z',
    });
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ code: 'INVALID_RESPONSE' }));
  });
});

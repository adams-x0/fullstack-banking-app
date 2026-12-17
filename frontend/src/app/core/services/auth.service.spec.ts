import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';
import { csrfInterceptor } from '../interceptors/csrf.interceptor';
import { errorInterceptor } from '../interceptors/error.interceptor';
import { AuthService, type RegisterResponse } from './auth.service';
import { NotificationService } from './notification.service';
import { SessionService } from './session.service';
import { ApiError } from '../models/api-error.model';

describe('AuthService HTTP and session integration', () => {
  const user = { userId: 8, username: 'sam', role: 'CUSTOMER' } as const;
  const profile = { firstName: 'Sam', lastName: 'Lee', email: 'sam@example.com' };
  const credentials = { username: user.username, password: 'test-only' };
  const token = { headerName: 'X-CSRF-TOKEN', token: 'before' };
  const unauthorized = { status: 401, statusText: 'Unauthorized' };
  const body = { code: 'AUTHENTICATION_REQUIRED', message: 'internal', fieldErrors: {} };
  let http: HttpTestingController;
  let auth: AuthService;
  let session: SessionService;
  let notifications: NotificationService;
  let client: HttpClient;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor, csrfInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    session = TestBed.inject(SessionService);
    notifications = TestBed.inject(NotificationService);
    client = TestBed.inject(HttpClient);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => {
    session.clear();
    http.verify();
  });

  it('registers without CSRF and returns the created profile', () => {
    const request = { ...profile, ...credentials };
    const response: RegisterResponse = { ...profile, ...user, createdAt: '2026-01-01T00:00:00' };
    const next = vi.fn();
    auth.register(request).subscribe(next);
    const registration = http.expectOne({ method: 'POST', url: '/api/auth/register' });
    expect(registration.request.body).toEqual(request);
    expect(registration.request.headers.has(token.headerName)).toBe(false);
    registration.flush(response, { status: 201, statusText: 'Created' });
    expect(next).toHaveBeenCalledExactlyOnceWith(response);
    expect(session.isAuthenticated()).toBe(false);
  });

  it('uses the rotated token for logout and invalidates it after 204', () => {
    const next = vi.fn();
    auth.login(user.username, credentials.password).subscribe(next);
    http.expectOne('/api/auth/csrf').flush(token);
    const login = http.expectOne({ method: 'POST', url: '/api/auth/login' });
    expect(login.request.body).toEqual(credentials);
    expect(login.request.headers.get(token.headerName)).toBe('before');
    login.flush(user);
    http.expectOne('/api/auth/csrf').flush({ ...token, token: 'after' });
    expect(next).toHaveBeenCalledExactlyOnceWith(user);
    auth.logout().subscribe();
    const logout = http.expectOne({ method: 'POST', url: '/api/auth/logout' });
    expect(logout.request.body).toBeNull();
    expect(logout.request.headers.get(token.headerName)).toBe('after');
    logout.flush(null, { status: 204, statusText: 'No Content' });
    const subscription = auth.logout().subscribe();
    http.expectOne('/api/auth/csrf');
    subscription.unsubscribe();
  });

  it('retrieves the current user with a single GET', () => {
    const next = vi.fn();
    auth.getCurrentUser().subscribe(next);
    http.expectOne({ method: 'GET', url: '/api/auth/me' }).flush(user);
    expect(next).toHaveBeenCalledExactlyOnceWith(user);
  });

  it.each([
    ['register', 409, 'USERNAME_TAKEN'],
    ['me', 401, 'AUTHENTICATION_REQUIRED'],
    ['logout', 403, 'ACCESS_DENIED'],
  ] as const)(
    'passes %s errors to the caller without duplicate banners',
    (endpoint, status, code) => {
      const error = vi.fn();
      if (endpoint === 'register')
        auth.register({ ...profile, ...credentials }).subscribe({ error });
      if (endpoint === 'me') auth.getCurrentUser().subscribe({ error });
      if (endpoint === 'logout') {
        auth.logout().subscribe({ error });
        http.expectOne('/api/auth/csrf').flush(token);
      }
      http
        .expectOne('/api/auth/' + endpoint)
        .flush({ ...body, code }, { status, statusText: 'Rejected' });
      expect(error).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status, code }));
      expect(error.mock.calls[0][0].message).not.toContain('internal');
      expect(notifications.error()).toBeNull();
    },
  );

  it('keeps invalid credentials inline without expiring a session', () => {
    session.loginHelper(user);
    const error = vi.fn();
    auth.login(user.username, credentials.password).subscribe({ error });
    http.expectOne('/api/auth/csrf').flush(token);
    http.expectOne('/api/auth/login').flush({ ...body, code: 'INVALID_CREDENTIALS' }, unauthorized);
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ code: 'INVALID_CREDENTIALS' }));
    expect(session.user()).toEqual(user);
    expect(notifications.error()).toBeNull();
    expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
  });

  it('expires once across concurrent failures and requires fresh CSRF on the next write', () => {
    session.loginHelper(user);
    const show = vi.spyOn(notifications, 'showError');
    const error = vi.fn();
    client.post('/api/write', {}).subscribe({ error });
    http.expectOne('/api/auth/csrf').flush(token);
    client.get('/api/read').subscribe({ error });
    http.expectOne('/api/write').flush(body, unauthorized);
    http.expectOne('/api/read').flush(body, unauthorized);
    expect(session.status()).toBe('unauthenticated');
    expect(sessionStorage.getItem('user')).toBeNull();
    expect(show).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('expired'));
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(2);
    const sub = auth.login(user.username, credentials.password).subscribe();
    http.expectOne('/api/auth/csrf');
    sub.unsubscribe();
  });

  it('ignores a late 401 belonging to an older login of the same user', () => {
    session.loginHelper(user);
    client.get('/api/read').subscribe({ error: vi.fn() });
    session.loginHelper(user);
    http.expectOne('/api/read').flush(body, unauthorized);
    expect(session.user()).toEqual(user);
    expect(notifications.error()).toBeNull();
  });

  it('propagates an ambiguous 403 without replaying the write or ending the session', () => {
    session.loginHelper(user);
    const error = vi.fn();
    client.post('/api/write', {}).subscribe({ error });
    http.expectOne('/api/auth/csrf').flush(token);
    http
      .expectOne('/api/write')
      .flush({ ...body, code: 'ACCESS_DENIED' }, { status: 403, statusText: 'Forbidden' });
    expect(error).toHaveBeenCalledWith(expect.any(ApiError));
    expect(session.user()).toEqual(user);
    expect(TestBed.inject(Router).navigateByUrl).not.toHaveBeenCalled();
    expect(notifications.error()).not.toContain('internal');
  });
});

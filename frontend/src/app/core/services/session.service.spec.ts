import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { APP_ROUTES } from '../constants/app-routes';
import { ApiError } from '../models/api-error.model';
import type { SessionUser } from '../models/session-user.model';
import { AuthService } from './auth.service';
import { CsrfTokenService } from './csrf-token.service';
import { SessionService } from './session.service';

describe('SessionService', () => {
  let session: SessionService;
  let router: Router;

  const auth = {
    logout: vi.fn<AuthService['logout']>(),
    getCurrentUser: vi.fn<AuthService['getCurrentUser']>(),
  };
  const csrf = { clear: vi.fn<CsrfTokenService['clear']>() };

  const customer: SessionUser = {
    userId: 7,
    username: 'jdoe',
    role: 'CUSTOMER',
  };

  beforeEach(() => {
    auth.logout.mockReset();
    auth.getCurrentUser.mockReset();
    csrf.clear.mockReset();

    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        { provide: CsrfTokenService, useValue: csrf },
      ],
    });

    session = TestBed.inject(SessionService);
    router = TestBed.inject(Router);

    // Check the requested destination without loading the login page.
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  afterEach(() => session.clear());

  it('makes a validated login immediately available to both guards without a second request', () => {
    session.loginHelper(customer);
    expect(session.user()).toEqual(customer);
    expect(session.role()).toBe('CUSTOMER');
    expect(JSON.parse(sessionStorage.getItem('user')!)).toEqual(customer);
    const authenticated = vi.fn();
    const role = vi.fn();
    session.isItAuthenticated().subscribe(authenticated);
    session.getRole().subscribe(role);
    expect(authenticated).toHaveBeenCalledWith(true);
    expect(role).toHaveBeenCalledWith('CUSTOMER');
    expect(auth.getCurrentUser).not.toHaveBeenCalled();
  });

  it('shares one server session check between guards and waits for the verified role', () => {
    sessionStorage.setItem('user', JSON.stringify({ ...customer, role: 'ADMIN' }));
    const response = new Subject<SessionUser>();
    auth.getCurrentUser.mockReturnValue(response);
    const authenticated = vi.fn();
    const role = vi.fn();
    session.isItAuthenticated().subscribe(authenticated);
    session.getRole().subscribe(role);
    expect(auth.getCurrentUser).toHaveBeenCalledTimes(1);
    expect(authenticated).not.toHaveBeenCalled();
    expect(role).not.toHaveBeenCalled();
    response.next(customer);
    response.complete();
    expect(authenticated).toHaveBeenCalledWith(true);
    expect(role).toHaveBeenCalledWith('CUSTOMER');
  });

  it('keeps the successful login when an older session check finishes late', () => {
    const response = new Subject<SessionUser>();
    auth.getCurrentUser.mockReturnValue(response);
    session.getUser().subscribe();
    session.loginHelper(customer);
    response.next({ userId: 8, username: 'other', role: 'EMPLOYEE' });
    response.complete();
    expect(session.user()).toEqual(customer);
  });

  it('starts signed out', () => {
    expect(session.user()).toBeNull();
    expect(session.role()).toBeNull();
    expect(session.isAuthenticated()).toBe(false);
    expect(session.logoutState()).toBe('idle');
  });

  it('exposes the role of the signed-in user', () => {
    session.setUser({ userId: 7, username: 'staff', role: 'EMPLOYEE' });

    expect(session.role()).toBe('EMPLOYEE');
    expect(session.isAuthenticated()).toBe(true);
  });

  it('clears the user and goes to sign in after successful logout', async () => {
    // Simulate the successful response from the logout API.
    auth.logout.mockReturnValue(of(undefined));
    session.setUser(customer);

    await session.logout();

    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(session.user()).toBeNull();
    expect(session.role()).toBeNull();
    expect(session.isAuthenticated()).toBe(false);
    expect(session.logoutState()).toBe('idle');
    expect(session.logoutError()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith(APP_ROUTES.login, {
      replaceUrl: true,
    });
  });

  it('clears the user and stale token when authentication has expired', async () => {
    auth.logout.mockReturnValue(
      throwError(() => new ApiError(401, 'AUTHENTICATION_REQUIRED', 'Please sign in.')),
    );
    session.setUser(customer);

    await session.logout();

    expect(session.user()).toBeNull();
    expect(csrf.clear).toHaveBeenCalledTimes(1);
    expect(session.logoutError()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith(APP_ROUTES.login, {
      replaceUrl: true,
    });
  });

  it.each([
    { status: 403, code: 'ACCESS_DENIED' },
    { status: 0, code: 'UNKNOWN_ERROR' },
    { status: 500, code: 'UNKNOWN_ERROR' },
    { status: 503, code: 'UNKNOWN_ERROR' },
  ])('marks logout unconfirmed after a failure with status $status', async ({ status, code }) => {
    auth.logout.mockReturnValue(
      throwError(() => new ApiError(status, code, 'Request failed.')),
    );
    session.setUser(customer);

    await session.logout();

    // The layout uses this state to hide protected content. The service
    // keeps the identity while the actual backend session remains uncertain.
    expect(session.logoutState()).toBe('unconfirmed');
    expect(session.logoutError()).toContain('couldn’t confirm');
    expect(session.user()).toEqual(customer);
    expect(csrf.clear).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('sends only one request while logout is pending', async () => {
    // A Subject lets the test hold the first reply until after the second call.
    const response = new Subject<void>();
    auth.logout.mockReturnValue(response);
    session.setUser(customer);

    const firstLogout = session.logout();
    expect(session.logoutState()).toBe('pending');

    await session.logout();
    expect(auth.logout).toHaveBeenCalledTimes(1);

    response.next(undefined);
    response.complete();
    await firstLogout;

    expect(session.logoutState()).toBe('idle');
    expect(session.user()).toBeNull();
  });
});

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

  const auth = { logout: vi.fn<AuthService['logout']>() };
  const csrf = { clear: vi.fn<CsrfTokenService['clear']>() };

  const customer: SessionUser = {
    userId: 7,
    username: 'jdoe',
    role: 'CUSTOMER',
  };

  beforeEach(() => {
    auth.logout.mockReset();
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
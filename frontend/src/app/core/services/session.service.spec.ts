import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { APP_ROUTES } from '../constants/app-routes';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';

describe('SessionService', () => {
  let session: SessionService;
  let router: Router;
  const auth = { logout: vi.fn() };

  beforeEach(() => {
    auth.logout.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: auth }],
    });
    session = TestBed.inject(SessionService);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('starts signed out', () => {
    expect(session.user()).toBeNull();
    expect(session.role()).toBeNull();
    expect(session.isAuthenticated()).toBe(false);
  });

  it('exposes the role of the signed-in user', () => {
    session.setUser({ userId: 7, username: 'staff', role: 'EMPLOYEE' });
    expect(session.role()).toBe('EMPLOYEE');
    expect(session.isAuthenticated()).toBe(true);
  });

  it('logs out through AuthService, clears the user, and goes to sign in', async () => {
    auth.logout.mockReturnValue(of(undefined));
    session.setUser({ userId: 7, username: 'jdoe', role: 'CUSTOMER' });

    await session.logout();

    expect(auth.logout).toHaveBeenCalledTimes(1);
    expect(session.user()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith(APP_ROUTES.login);
  });

  it('still signs out locally when the server request fails', async () => {
    auth.logout.mockReturnValue(throwError(() => new Error('Session expired')));
    session.setUser({ userId: 7, username: 'jdoe', role: 'CUSTOMER' });

    await session.logout();

    expect(session.user()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith(APP_ROUTES.login);
  });
});

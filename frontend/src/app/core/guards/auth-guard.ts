import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { ROLE_HOME } from '../constants/app-routes';
import { SessionService } from '../services/session.service';
import { loginDestination } from './return-url';

/**
 * Blocks signed-out visitors from the signed-in areas of the app.
 *
 * Registered with `canActivateChild` on each role branch
 * (dashboard-layout.routes.ts), so it runs for every page under it.
 *
 * It asks `SessionService.getUser()` instead of reading a signal. On a fresh
 * page load the signal is still empty, and `getUser()` first restores the
 * session through `/api/auth/me`. All guards share that one check.
 *
 * - Signed in: allow navigation.
 * - Signed out: redirect to `/login`, keeping the requested URL as `returnUrl`
 *   when it is safe, so the user lands there after signing in.
 *
 * This only controls what the browser shows. The backend still has to
 * enforce access on every API call.
 */
export const authGuard: CanActivateChildFn = (_, state) => {
  const router = inject(Router);
  return inject(SessionService)
    .getUser()
    .pipe(map((user) => (user ? true : loginDestination(router, state.url))));
};

/**
 * Keeps signed-in users out of the sign-in and registration pages.
 *
 * Applied to `/login` and `/register` (auth.routes.ts). A signed-in user is
 * redirected to the home page for their role, and a visitor may continue.
 */
export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(SessionService)
    .getUser()
    .pipe(map((user) => (user ? router.parseUrl(ROLE_HOME[user.role]) : true)));
};
import { inject } from '@angular/core';
import { CanActivateChildFn, CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { ROLE_HOME } from '../constants/app-routes';
import { SessionService } from '../services/session.service';
import { loginDestination } from './return-url';

export const authGuard: CanActivateChildFn = (_, state) => {
  const router = inject(Router);
  return inject(SessionService)
    .getUser()
    .pipe(map((user) => (user ? true : loginDestination(router, state.url))));
};

export const guestGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(SessionService)
    .getUser()
    .pipe(map((user) => (user ? router.parseUrl(ROLE_HOME[user.role]) : true)));
};

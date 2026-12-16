import { CanActivateChildFn } from '@angular/router';

import { SessionService } from '../services/session.service';
import { inject } from '@angular/core';
import { Router } from '@angular/router';

export const authGuard: CanActivateChildFn = (childRoute, state) => {
  //return true;
  const router = inject(Router);

  if (inject(SessionService).isAuthenticated()) {
    return true;
  }
  return router.createUrlTree(['/login'], {queryParams: {returnUrl: state.url}})
};

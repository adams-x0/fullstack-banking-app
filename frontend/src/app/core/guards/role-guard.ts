import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { APP_ROUTES } from '../constants/app-routes';
import type { UserRole } from '../models/user-role.model';
import { SessionService } from '../services/session.service';

// Both child guards can start together. Wait for the same session check as authGuard.
function requireRole(required: UserRole): CanActivateChildFn {
  return (_, state) => {
    const router = inject(Router);
    return inject(SessionService)
      .getRole()
      .pipe(
        map(
          (role) =>
            role === required ||
            router.createUrlTree([APP_ROUTES.accessDenied], {
              queryParams: { returnUrl: state.url },
            }),
        ),
      );
  };
}

export const employeeGuard = requireRole('EMPLOYEE');
export const customerGuard = requireRole('CUSTOMER');
export const adminGuard = requireRole('ADMIN');

export const roleGuard: CanActivateChildFn = (childRoute, state) => {
  return true;
};

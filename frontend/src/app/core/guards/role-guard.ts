import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { APP_ROUTES } from '../constants/app-routes';
import { isUserRole, type UserRole } from '../models/user-role.model';
import { SessionService } from '../services/session.service';

function checkRoles(required: unknown) {
  const router = inject(Router);
  const roles = Array.isArray(required) ? required : [required];
  const valid = roles.length > 0 && roles.every(isUserRole);
  return inject(SessionService)
    .getRole()
    .pipe(
      map((role) =>
        valid && isUserRole(role) && roles.includes(role)
          ? true
          : router.parseUrl(APP_ROUTES.accessDenied),
      ),
    );
}

function requireRole(role: UserRole): CanActivateChildFn {
  return () => checkRoles(role);
}

export const employeeGuard = requireRole('EMPLOYEE');
export const customerGuard = requireRole('CUSTOMER');
export const adminGuard = requireRole('ADMIN');

export const roleGuard: CanActivateChildFn = (route) => checkRoles(route.data['roles']);

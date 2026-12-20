import { inject } from '@angular/core';
import { CanActivateChildFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { APP_ROUTES } from '../constants/app-routes';
import { isUserRole, type UserRole } from '../models/user-role.model';
import { SessionService } from '../services/session.service';

/**
 * Shared check behind every role guard: does the signed-in user have one of
 * the required roles?
 *
 * `required` is typed `unknown` because it may come from route `data`, which
 * is not type-checked. It can be one role or a list of roles.
 *
 * The check fails closed. If the configuration is empty or contains anything
 * that is not a known role, or the user has no role, navigation goes to Access
 * Denied instead of being allowed. A typo in a route definition therefore
 * blocks a page rather than exposing it.
 *
 * Signed-out visitors are handled earlier by `authGuard`, which runs first in
 * each `canActivateChild` list.
 */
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

/** Builds a guard that allows exactly one role. */
function requireRole(role: UserRole): CanActivateChildFn {
  return () => checkRoles(role);
}

// One guard per role area, used in dashboard-layout.routes.ts.
export const employeeGuard = requireRole('EMPLOYEE');
export const customerGuard = requireRole('CUSTOMER');
export const adminGuard = requireRole('ADMIN');

/**
 * Generic guard for routes that accept several roles. The allowed roles are
 * read from the route, for example `data: { roles: ['EMPLOYEE', 'ADMIN'] }`.
 */
export const roleGuard: CanActivateChildFn = (route) => checkRoles(route.data['roles']);
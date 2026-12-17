import { PRIMARY_OUTLET, Router, type UrlTree } from '@angular/router';
import { APP_ROUTES } from '../constants/app-routes';
import { USER_ROLES, type UserRole } from '../models/user-role.model';

const RETURN_PATHS: Readonly<Record<UserRole, ReadonlySet<string>>> = {
  CUSTOMER: new Set([
    ...Object.values(APP_ROUTES.customer),
    `${APP_ROUTES.customer.applications}/individual`,
    `${APP_ROUTES.customer.applications}/joint`,
  ]),
  EMPLOYEE: new Set(Object.values(APP_ROUTES.employee)),
  ADMIN: new Set(Object.values(APP_ROUTES.admin)),
};

const DETAIL_PATHS: Readonly<Record<UserRole, RegExp>> = {
  CUSTOMER: /^\/customer\/accounts\/[1-9]\d*$/,
  EMPLOYEE: /^\/employee\/customers\/[1-9]\d*$/,
  ADMIN: /^\/admin\/accounts\/[1-9]\d*$/,
};

export function safeReturnUrl(
  router: Router,
  requestedUrl: string | null,
  role?: UserRole,
): UrlTree | null {
  if (!requestedUrl?.startsWith('/') || requestedUrl.startsWith('//')) {
    return null;
  }

  // Reject backslashes and control characters before parsing the URL.
  if (/[\\\u0000-\u001f\u007f]/.test(requestedUrl)) {
    return null;
  }

  const tree = router.parseUrl(requestedUrl);
  const primary = tree.root.children[PRIMARY_OUTLET];

  // Our dashboard paths use one primary outlet. Reject auxiliary outlets,
  // nested outlet syntax, and matrix parameters in a supplied destination.
  if (!primary || Object.keys(tree.root.children).length !== 1 || primary.hasChildren()) {
    return null;
  }

  // Check decoded path segments so encoded separators and dot segments
  // cannot change how the allowlist interprets the path.
  const hasUnsupportedSegment = primary.segments.some(
    ({ path, parameters }) =>
      path === '.' ||
      path === '..' ||
      /[/\\\u0000-\u001f\u007f]/.test(path) ||
      Object.keys(parameters).length > 0,
  );

  if (hasUnsupportedSegment) return null;

  const path = '/' + primary.segments.map((segment) => segment.path).join('/');
  const roles = role ? [role] : USER_ROLES;
  return roles.some((r) => RETURN_PATHS[r].has(path) || DETAIL_PATHS[r].test(path)) ? tree : null;
}

export function loginDestination(router: Router, url: string): UrlTree {
  const target = safeReturnUrl(router, url);
  return router.createUrlTree([APP_ROUTES.login], {
    queryParams: target ? { returnUrl: router.serializeUrl(target) } : {},
  });
}

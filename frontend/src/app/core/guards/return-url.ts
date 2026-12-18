import { PRIMARY_OUTLET, Router, type UrlTree } from '@angular/router';
import { APP_ROUTES } from '../constants/app-routes';
import { USER_ROLES, type UserRole } from '../models/user-role.model';

/** Exact page paths each role may be sent back to after signing in. */
const RETURN_PATHS: Readonly<Record<UserRole, ReadonlySet<string>>> = {
  CUSTOMER: new Set(Object.values(APP_ROUTES.customer)),
  EMPLOYEE: new Set(Object.values(APP_ROUTES.employee)),
  ADMIN: new Set(Object.values(APP_ROUTES.admin)),
};

/**
 * Detail pages that include a record id. The id must be a positive integer
 * without leading zeros, so only well-formed ids are accepted.
 */
const DETAIL_PATHS: Readonly<Record<UserRole, RegExp>> = {
  CUSTOMER: /^\/customer\/accounts\/[1-9]\d*$/,
  EMPLOYEE: /^\/employee\/customers\/[1-9]\d*$/,
  ADMIN: /^\/admin\/accounts\/[1-9]\d*$/,
};

/**
 * Validates a `returnUrl` and returns it as a `UrlTree`, or `null` if it is
 * not safe to navigate to.
 *
 * The value comes from the query string, which anyone can edit or put in a
 * link. Without validation, a crafted link such as
 * `/login?returnUrl=https://evil.example` could send a user to another site
 * right after they sign in (an open redirect). So only in-app paths on an
 * allowlist are accepted.
 *
 * @param router       Used to parse the URL the same way Angular will.
 * @param requestedUrl The raw `returnUrl` value, or `null` if absent.
 * @param role         When given, the path must belong to that role. This
 *                     stops a customer being sent to an admin page after login.
 *                     When omitted, a path allowed for any role is accepted;
 *                     this is the case before anyone has signed in.
 * @returns The parsed URL when it passes every check, otherwise `null`. Callers
 *          fall back to a default destination such as the role's home page.
 */
export function safeReturnUrl(
  router: Router,
  requestedUrl: string | null,
  role?: UserRole,
): UrlTree | null {
  // Must be a path inside this app. A leading '//' is a protocol-relative URL
  // that browsers treat as another host.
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

  // Rebuild the path from the parsed segments and compare it with the
  // allowlist. The query string is not part of the comparison.
  const path = '/' + primary.segments.map((segment) => segment.path).join('/');
  const roles = role ? [role] : USER_ROLES;
  return roles.some((r) => RETURN_PATHS[r].has(path) || DETAIL_PATHS[r].test(path)) ? tree : null;
}

/**
 * Builds the redirect to the sign-in page for a user who is not signed in.
 *
 * The page they asked for is kept as `returnUrl` only if it passes
 * `safeReturnUrl`. Otherwise the user goes to a plain `/login`.
 */
export function loginDestination(router: Router, url: string): UrlTree {
  const target = safeReturnUrl(router, url);
  return router.createUrlTree([APP_ROUTES.login], {
    queryParams: target ? { returnUrl: router.serializeUrl(target) } : {},
  });
}
import { isUserRole, type UserRole } from './user-role.model';

/**
 * The signed-in user, as returned by POST /api/auth/login and GET /api/auth/me
 * (AuthUser in auth.service.ts), with the role narrowed to a known UserRole.
 */
export interface SessionUser {
  userId: number;
  username: string;
  role: UserRole;
}

export function isSessionUser(
  user: { userId: number; username: string; role: string } | null,
): user is SessionUser {
  return (
    !!user &&
    isUserRole(user.role) &&
    Number.isSafeInteger(user.userId) &&
    user.userId > 0 &&
    typeof user.username === 'string' &&
    !!user.username.trim()
  );
}

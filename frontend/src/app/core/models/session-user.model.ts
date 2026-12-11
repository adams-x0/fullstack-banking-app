import type { UserRole } from './user-role.model';

/**
 * The signed-in user, as returned by POST /api/auth/login and GET /api/auth/me
 * (AuthUser in auth.service.ts), with the role narrowed to a known UserRole.
 */
export interface SessionUser {
  userId: number;
  username: string;
  role: UserRole;
}

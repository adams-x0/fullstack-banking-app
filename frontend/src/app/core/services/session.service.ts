import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { APP_ROUTES } from '../constants/app-routes';
import type { SessionUser } from '../models/session-user.model';
import type { UserRole } from '../models/user-role.model';
import { AuthService } from './auth.service';

/**
 * Holds the signed-in user for the whole app.
 *
 * Navigation reads `role()` to decide which links to show. The login feature
 * should call `setUser()` with the user returned by AuthService.login() (and on
 * start-up with AuthService.getCurrentUser()), after checking the role with
 * `isUserRole()` from user-role.model.ts.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  private readonly currentUser = signal<SessionUser | null>(null);

  readonly user = this.currentUser.asReadonly();
  readonly role = computed<UserRole | null>(() => this.currentUser()?.role ?? null);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);

  setUser(user: SessionUser | null): void {
    this.currentUser.set(user);
  }

  clear(): void {
    this.setUser(null);
  }

  /**
   * Ends the Spring session through AuthService.logout() (csrfInterceptor adds
   * the CSRF token), clears the local user, and returns to the sign-in page.
   * The local session is cleared even if the request fails, e.g. because the
   * session had already expired.
   */
  async logout(): Promise<void> {
    try {
      await firstValueFrom(this.auth.logout(), { defaultValue: undefined });
    } catch {
      // Nothing else to do: the user is signed out locally either way.
    }
    this.clear();
    await this.router.navigateByUrl(APP_ROUTES.login);
  }
}

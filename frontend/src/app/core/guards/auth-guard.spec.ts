import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  provideRouter,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, Observable, Subject } from 'rxjs';
import { vi } from 'vitest';
import { SessionService } from '../services/session.service';
import { USER_ROLES } from '../models/user-role.model';
import type { SessionUser } from '../models/session-user.model';
import { authGuard } from './auth-guard';

describe('authGuard', () => {
  let verified: Subject<SessionUser | null>;
  beforeEach(() => {
    verified = new Subject();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: SessionService,
          useValue: { getUser: () => verified },
        },
      ],
    });
  });

  function run(url: string) {
    return TestBed.runInInjectionContext(() =>
      authGuard(new ActivatedRouteSnapshot(), { url } as RouterStateSnapshot),
    ) as Observable<true | UrlTree>;
  }

  it.each(USER_ROLES)('waits for verified %s', (role) => {
    const result = vi.fn();
    run('/customer/accounts').subscribe(result);
    expect(result).not.toHaveBeenCalled();
    verified.next({ role, userId: 1, username: 'sam' });
    expect(result).toHaveBeenCalledExactlyOnceWith(true);
  });

  it.each([
    '/customer/applications?status=PENDING#list',
    '/employee/customers/7',
    '/admin/dashboard',
    '//external.test',
    '/login',
    '/customer/unknown',
    '/customer/accounts%2F7',
  ])('filters return destination %s', async (url) => {
    const result = firstValueFrom(run(url));
    verified.next(null);
    const target = (await result) as UrlTree;
    expect(target.root.children['primary'].segments[0].path).toBe('login');
    const valid = [
      '/customer/applications?status=PENDING#list',
      '/employee/customers/7',
      '/admin/dashboard',
    ].includes(url);
    expect(target.queryParams['returnUrl']).toBe(valid ? url : undefined);
  });
});

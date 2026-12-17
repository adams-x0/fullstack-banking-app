import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  CanActivateChildFn,
  provideRouter,
  RouterStateSnapshot,
  UrlTree,
} from '@angular/router';
import { firstValueFrom, Observable, of } from 'rxjs';
import { SessionService } from '../services/session.service';
import { USER_ROLES } from '../models/user-role.model';
import { roleGuard, customerGuard, employeeGuard, adminGuard } from './role-guard';

describe('role guards', () => {
  async function check(guard: CanActivateChildFn, role: unknown, roles?: unknown) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: SessionService,
          useValue: { getRole: () => of(role) },
        },
      ],
    });
    const route = new ActivatedRouteSnapshot();
    route.data = { roles };
    const result = await firstValueFrom(
      TestBed.runInInjectionContext(() => guard(route, {} as RouterStateSnapshot)) as Observable<
        true | UrlTree
      >,
    );
    return result === true ? true : result.toString();
  }

  const guards = { CUSTOMER: customerGuard, EMPLOYEE: employeeGuard, ADMIN: adminGuard };
  for (const area of USER_ROLES) {
    it.each([...USER_ROLES, null, 'OTHER'])('checks %s against ' + area, async (role) => {
      expect(await check(guards[area], role)).toBe(role === area ? true : '/access-denied');
    });
  }

  it.each(USER_ROLES)('checks shared staff permissions for %s', async (role) => {
    expect(await check(roleGuard, role, ['EMPLOYEE', 'ADMIN'])).toBe(
      role === 'CUSTOMER' ? '/access-denied' : true,
    );
  });

  it('accepts one permitted role', async () => {
    expect(await check(roleGuard, 'CUSTOMER', 'CUSTOMER')).toBe(true);
  });

  for (const roles of [undefined, null, [], ['ADMIN', 'OTHER'], 'OTHER', {}]) {
    it('denies invalid metadata ' + JSON.stringify(roles), async () => {
      expect(await check(roleGuard, 'ADMIN', roles)).toBe('/access-denied');
    });
  }
});

import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, EMPTY, filter, throwError } from 'rxjs';
import { ApiError } from '../models/api-error.model';
import { SessionService } from '../services/session.service';

/** Bind every customer read and write to the verified identity before fetching CSRF. */
export const customerIdentityInterceptor: HttpInterceptorFn = (request, next) => {
  if (!/^\/api\/accounts(?:[/?#]|$)/.test(request.url)) return next(request);
  const session = inject(SessionService);
  const user = session.user();
  const version = session.sessionVersion;
  if (user?.role !== 'CUSTOMER' || session.status() !== 'authenticated' ||
      session.logoutState() !== 'idle') {
    return throwError(() => new ApiError(403, 'CUSTOMER_SESSION_REQUIRED',
      'Verify your customer session before continuing.'));
  }
  const bound = request.clone({ setHeaders: { 'X-Expected-User-Id': String(user.userId) } });
  // A late 401 or 409 must not invalidate the session that superseded this request.
  const current = () => session.sessionVersion === version && session.logoutState() === 'idle';
  return next(bound).pipe(
    filter(current),
    catchError(error => current() ? throwError(() => error) : EMPTY),
  );
};

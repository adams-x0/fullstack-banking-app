import { CanActivateChildFn } from '@angular/router';

import { SessionService } from '../services/session.service';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';

export const authGuard: CanActivateChildFn = (childRoute, state) => {
  //return true;
  const router = inject(Router);

  //console.log("authentication:"); //debug
  //console.log(inject(SessionService).user()); //debug
  //console.log(inject(SessionService).isAuthenticated()); //debug
  //console.log(inject(SessionService).checkAuthStatus()); //debug //regular function does not wait for subscribe block it seems?
  /*
  inject(SessionService).checkAuthStatus2().subscribe({
    next: (x) => {
      if (x != null) {

      }
    }
  });
  */
  /*
  if (inject(SessionService).isAuthenticated()) {
    return true;
  } /* else {
    console.log("got here"); 
    //return false;
  } */ //debug


  return inject(SessionService).isItAuthenticated().pipe(
    map(
      (x) => {
        if (x == false) {
          return router.createUrlTree(['/login'], {queryParams: {returnUrl: state.url}});
        } else {
          return true;
        }
      }
    )
  );

  /*if (inject(SessionService).isAuthenticated()) {
    return true;
  } /*else {
    //return router.createUrlTree(['/login'], {queryParams: {returnUrl: state.url}});
  }*/
  //return router.createUrlTree(['/login'], {queryParams: {returnUrl: state.url}})
};

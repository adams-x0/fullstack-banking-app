import { CanActivateChildFn } from '@angular/router';

import { inject } from '@angular/core';
import { SessionService } from '../services/session.service';
import { Router } from '@angular/router';

export const roleGuard: CanActivateChildFn = (childRoute, state) => {
  return true;
};

export const employeeGuard: CanActivateChildFn = (childRoute, state) => {
  //return toSignal(inject(AuthService).getCurrentUserRole()) == "Employee";


  //TODO: find some way to only call for role once?
  //TODO: should I use const here? or what's standard way to read observable?
  /*
  const foobar = toSignal(inject(AuthService).getCurrentUserRole());
  return foobar() == 'EMPLOYEE'; //TODO: use enumerated type in user-role.model.ts?
  */
 
  if (inject(SessionService).getRole() == 'EMPLOYEE') {
    return true;
  }
  const router = inject(Router);
  return router.createUrlTree(['/access-denied'], {queryParams: {returnUrl: state.url}})
};

export const customerGuard: CanActivateChildFn = (childRoute, state) => {
  /*
  const foobar = toSignal(inject(AuthService).getCurrentUserRole());
  return foobar() == 'CUSTOMER'; //TODO: use enumerated type in user-role.model.ts
  */
  if (inject(SessionService).getRole() == 'CUSTOMER') {
    return true;
  }
  const router = inject(Router);
  return router.createUrlTree(['/access-denied'], {queryParams: {returnUrl: state.url}})
};

export const adminGuard: CanActivateChildFn = (childRoute, state) => {
  /*
  const foobar = toSignal(inject(AuthService).getCurrentUserRole());
  return foobar() == 'ADMIN'; //TODO: use enumerated type in user-role.model.ts
  */
  //console.log("got here"); //debug
  console.log(inject(SessionService).getUser());
  if (inject(SessionService).getRole() == 'ADMIN') {
    return true;
  }
  //console.log(inject(SessionService).role()); //debug
  const router = inject(Router);
  return router.createUrlTree(['/access-denied'], {queryParams: {returnUrl: state.url}})
};
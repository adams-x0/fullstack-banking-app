import { Routes } from '@angular/router';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const authRoutes: Routes = [
  { path: 'login', title: 'Login', loadComponent: unavailable },
  { path: 'register', title: 'Register', loadComponent: unavailable },
];

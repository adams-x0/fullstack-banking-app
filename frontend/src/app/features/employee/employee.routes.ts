import { Routes } from '@angular/router';

const unavailable = () =>
  import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable);

export const employeeRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', title: 'Employee dashboard', loadComponent: unavailable },
  { path: 'customers', title: 'Customers', loadComponent: unavailable },
  { path: 'customers/:id', title: 'Customer details', loadComponent: unavailable },
  { path: 'applications', title: 'Applications', loadComponent: unavailable },
];

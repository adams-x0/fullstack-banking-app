import { Routes } from '@angular/router';
import  { APP_ROUTES } from '../../core/constants/app-routes';
import { pageTitle } from '../../core/constants/branding';

const staffCustomers = () =>
  import('./views/staff-customers/staff-customers').then((m) => m.StaffCustomers);

export const employeeRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  {
    path: 'dashboard',
    title: pageTitle('Employee dashboard'),
    loadComponent: () =>
      import('./views/employee-dashboard/employee-dashboard').then((m) => m.EmployeeDashboard),
  },
  {
    path: 'customers',
    pathMatch: 'full',
    title: pageTitle('Customers'),
    data: { customersUrl: APP_ROUTES.employee.customers },
    loadComponent: staffCustomers,
  },
  {
    // The same view uses :id to switch from directory mode to detail mode.
    path: 'customers/:id',
    title: pageTitle('Customer details'),
    data: { customersUrl: APP_ROUTES.employee.customers },
    loadComponent: staffCustomers,
  },
  {
    // BANK-61 replaces this placeholder with the staff review workflow.
    path: 'applications',
    title: 'Applications',
    loadComponent: () =>
      import('../errors/views/route-unavailable/route-unavailable').then((m) => m.RouteUnavailable),
  },
];

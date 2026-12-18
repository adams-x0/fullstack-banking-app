import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth-guard';
import { adminGuard, customerGuard, employeeGuard } from '../../core/guards/role-guard';

/**
 * Signed-in areas, all rendered inside `DashboardLayout` (sidebar, header,
 * logout). Each role area is lazy-loaded and protected by two guards that run
 * in order on every child page:
 * 1. `authGuard`: signed-out visitors go to `/login` with a `returnUrl`.
 * 2. The role guard: a signed-in user with the wrong role goes to Access Denied.
 *
 * So `/customer/accounts` leads to sign-in, the page, or Access Denied
 * depending on who asks. Mount this branch only after both guards are wired.
 */
export const dashboardLayoutRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./dashboard-layout').then((m) => m.DashboardLayout),
    children: [
      {
        path: 'customer',
        canActivateChild: [authGuard, customerGuard],
        loadChildren: () =>
          import('../../features/customer/customer.routes').then((m) => m.customerRoutes),
      },
      {
        path: 'employee',
        canActivateChild: [authGuard, employeeGuard],
        loadChildren: () =>
          import('../../features/employee/employee.routes').then((m) => m.employeeRoutes),
      },
      {
        path: 'admin',
        canActivateChild: [authGuard, adminGuard],
        loadChildren: () => import('../../features/admin/admin.routes').then((m) => m.adminRoutes),
      },
    ],
  },
];
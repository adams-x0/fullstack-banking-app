import { Routes } from '@angular/router';
import { authGuard } from '../../core/guards/auth-guard';
import { adminGuard, customerGuard, employeeGuard } from '../../core/guards/role-guard';

// Mount this branch only after the session and per-role guards are wired.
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

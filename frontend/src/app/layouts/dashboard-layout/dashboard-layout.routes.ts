import { Routes } from '@angular/router';

// Mount this branch only after the session and per-role guards are wired.
export const dashboardLayoutRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./dashboard-layout').then((m) => m.DashboardLayout),
    children: [
      {
        path: 'customer',
        loadChildren: () =>
          import('../../features/customer/customer.routes').then((m) => m.customerRoutes),
      },
      {
        path: 'employee',
        loadChildren: () =>
          import('../../features/employee/employee.routes').then((m) => m.employeeRoutes),
      },
      {
        path: 'admin',
        loadChildren: () => import('../../features/admin/admin.routes').then((m) => m.adminRoutes),
      },
    ],
  },
];

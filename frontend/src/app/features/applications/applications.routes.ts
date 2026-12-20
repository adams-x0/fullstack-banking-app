import { Routes } from '@angular/router';
import { pageTitle } from '../../core/constants/branding';

export const applicationsRoutes: Routes = [
  {
    // /customer/applications remains the status page
    path: '',
    pathMatch: 'full',
    title: pageTitle('Application status'),
    loadComponent: () =>
      import('./views/application-status/application-status').then((m) => m.ApplicationStatus),
  },
  {
    // The parent customer route already  applies the authentication and role guards.
    path: 'individual',
    title: pageTitle('Individual application'),
    loadComponent: () =>
      import('./views/individual-application/individual-application').then(
        (m) => m.IndividualApplication,
      ),
    },
  {
    path: 'joint',
    title: pageTitle('Joint application'),
    loadComponent: () =>
      import('./views/joint-application/joint-application').then((m) => m.JointApplication),
  },
];

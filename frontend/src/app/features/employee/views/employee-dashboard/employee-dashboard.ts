import { Component } from '@angular/core';
import { RouterLink, Routes } from '@angular/router';
import { APP_ROUTES } from '../../../../core/constants/app-routes';

@Component({
  selector: 'app-employee-dashboard',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './employee-dashboard.html',
})
export class EmployeeDashboard {
//   Keep these links aligned with the sidebar and the employee route definitions.
  protected readonly routes = APP_ROUTES.employee
}

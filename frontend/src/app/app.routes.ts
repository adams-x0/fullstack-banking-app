import { Routes } from '@angular/router';
import {App} from './app';
import {Login} from './features/auth/views/login/login';
import {Register} from './features/auth/views/register/register';
import {Dashboard} from './features/customer/views/dashboard/dashboard';
import {AccountList} from "./features/accounts/views/account-list/account-list";
import {AccountDetail} from "./features/accounts/views/account-detail/account-detail";
import {IndividualApplication} from "./features/applications/views/individual-application/individual-application";
import {JointApplication} from "./features/applications/views/joint-application/joint-application";
import {ApplicationStatus} from "./features/applications/views/application-status/application-status";
import {Invitations} from "./features/applications/views/invitations/invitations";
import {Withdraw} from "./features/transactions/views/withdraw/withdraw";
import {Deposit} from "./features/transactions/views/deposit/deposit";
import {Transfer} from "./features/transactions/views/transfer/transfer";
import { EmployeeDashboard } from './features/employee/views/employee-dashboard/employee-dashboard';
import { CustomerList } from './features/employee/views/customer-list/customer-list';
import { CustomerDetail } from './features/employee/views/customer-detail/customer-detail';
import { Applications } from './features/employee/views/applications/applications';
import { AdminDashboard } from './features/admin/views/admin-dashboard/admin-dashboard';
import { AdminCustomerList } from './features/admin/views/admin-customer-list/admin-customer-list';
import { AdminAccountList } from './features/admin/views/admin-account-list/admin-account-list';
import { AdminAccountDetail } from './features/admin/views/admin-account-detail/admin-account-detail';
import { AdminApplications } from './features/admin/views/admin-applications/admin-applications';
import { Transactions } from './features/admin/views/transactions/transactions';
import { AccessDenied } from './features/errors/views/access-denied/access-denied';
import { NotFoundFallback } from './features/errors/views/not-found-fallback/not-found-fallback';

export const routes: Routes = [
  {path: '', component: App,}, //TODO: idk if app is the right component
  //TODO: empty path need fulllink or smth modification
  {path: 'login', component: Login,},
  {path: 'register', component: Register},
  {path: 'customer/dashboard', component: Dashboard},
  {path: 'customer/accounts', component: AccountList},
  {path: 'customer/accounts/:id', component: AccountDetail},
  {path: 'customer/applications/individual', component: IndividualApplication},
  {path: 'customer/applications/joint', component: JointApplication},
  {path: 'customer/applications/status', component: ApplicationStatus},
  {path: 'customer/invitations', component: Invitations},
  {path: 'customer/transactions/deposit', component: Deposit},
  {path: 'customer/transactions/withdraw', component: Withdraw},
  {path: 'customer/transactions/transfer', component: Transfer},
  {path: 'employee/dashboard', component: EmployeeDashboard},
  {path: 'employee/customers', component: CustomerList},
  {path: 'employee/customers/:id', component: CustomerDetail},
  {path: 'employee/applications', component: Applications},
  {path: 'admin/dashboard', component: AdminDashboard},
  {path: 'admin/customers', component: AdminCustomerList},
  {path: 'admin/accounts', component: AdminAccountList},
  {path: 'admin/accounts/:id', component: AdminAccountDetail},
  {path: 'admin/applications', component: AdminApplications},
  {path: 'admin/transactions', component: Transactions},
  {path: 'access-denied', component: AccessDenied},
  {path: '**', component: NotFoundFallback},
];

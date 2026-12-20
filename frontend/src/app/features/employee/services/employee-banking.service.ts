import { HttpClient, type HttpContext } from "@angular/common/http";
import { inject, Injectable } from '@angular/core';
import type { AccountResponse } from "../../accounts/models/account-response.model";
import type { CustomerAccountResponse } from "../models/customer-account-response.model";

const STAFF_API = '/api/v1/bank';

@Injectable({ providedIn: 'root' })
export class EmployeeBankingService {
  private readonly http = inject(HttpClient);

  // Return the backend rows so staff views can group them by customer or account.
  getCustomers(context?: HttpContext) {
    return this.http.get<CustomerAccountResponse[]>(`${STAFF_API}/customers`, { context });
  }

  // Spring reads the account ID from the URL and the reviewer from the session.
  approveAccount(accountId: number, context?: HttpContext) {
    return this.http.post<AccountResponse>(`${STAFF_API}/accounts/${accountId}/approve`, null, {
      context,
    });
  }

  // Denial uses the same response shape. A failed write reaches the caller once.
  denyAccount(accountId: number, context?: HttpContext) {
    return this.http.post<AccountResponse>(`${STAFF_API}/accounts/${accountId}/deny`, null, { context },);
  }
}

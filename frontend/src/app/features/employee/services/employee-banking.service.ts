import { HttpClient } from "@angular/common/http";
import { inject, Injectable } from '@angular/core';
import type { AccountResponse } from "../../accounts/models/account-response.model";
import type { CustomerAccountResponse } from "../models/customer-account-response.model";

const STAFF_API = '/api/v1/bank';

@Injectable({ providedIn: 'root' })
export class EmployeeBankingService {
    private readonly http = inject(HttpClient);

    // Return the backend rows so each staff view can group them for its own use
    getCustomers() {
        return this.http.get<CustomerAccountResponse[]>(`${STAFF_API}/customers`);
    }

    // Spring reads the account ID from the URL and the reviewer from the session.
    approveAccount(accountId: number) {
        return this.http.post<AccountResponse>(
            `${STAFF_API}/accounts/${accountId}/approve`,
            null,
        );
    }

    // Denial uses the same response DTO as approval. Let any error reach the
    // caller so the review screen can display it without retrying the write.
    denyAccount(accountId: number) {
        return this.http.post<AccountResponse>(
            `${STAFF_API}/accounts/${accountId}/deny`,
            null,
        );
    }
}
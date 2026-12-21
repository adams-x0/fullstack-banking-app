import { HttpClient } from '@angular/common/http';
import { Service } from '@angular/core';
import { inject } from '@angular/core';
import { AccountResponse } from '../../accounts/models/account-response.model';

@Service()
export class AdminService {
    private http = inject(HttpClient)
    private url = '/api/v1/bank/accounts';

    cancelAccount(id : number | String) {
        //console.log(`${this.url}/${id}/cancel`);
        return this.http.post<AccountResponse>(`${this.url}/${id}/cancel`, null);
    }
}

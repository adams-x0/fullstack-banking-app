import { HttpClient } from '@angular/common/http';
import { Service } from '@angular/core';
import { inject } from '@angular/core';
import { AccountResponse } from '../../accounts/models/account-response.model';
import { TransferInput } from '../../transactions/models/transaction.model';

@Service()
export class AdminService {
    private http = inject(HttpClient)
    private url = '/api/v1/bank/accounts';

    cancelAccount(id : number | String) {
        //console.log(`${this.url}/${id}/cancel`);
        return this.http.post<AccountResponse>(`${this.url}/${id}/cancel`, null);
    }

    adminTransfer(fromId : number | String, toId : number | String, amt: number) {
        let foobar : TransferInput = {sourceAccountId: fromId as string, destinationAccountId: toId as string, amountCents: amt*100}
        return this.http.post<AccountResponse>(`${this.url}/transfer`, null)
    }
    //TODO: have I made the mistake of not putting in whole cents before?
}

import { HttpClient, HttpContext } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import type { Observable } from "rxjs";
import { HANDLE_ERROR_INLINE } from "../../../core/interceptors/error.interceptor";
import type {
    IndividualAccountApplicationResponse,
    JointAccountApplicationRequest,
    JointAccountApplicationResponse
} from '../models/account-application.model'

const APPLICATIONS_URL = '/api/accounts/applications';

@Injectable({ providedIn: 'root' })
export class AccountApplicationService {
    private readonly http = inject(HttpClient);

    submitIndividualApplication(): Observable<IndividualAccountApplicationResponse> {
        // Spring reads the applicant from the session. HttpClient uses null
        // here to send a POST with no body.
        return this.http.post<IndividualAccountApplicationResponse>(
            `${APPLICATIONS_URL}/individual`,
            null,
            { context: new HttpContext().set(HANDLE_ERROR_INLINE, true) },
        );
    }

    submitJointApplication(
        request: JointAccountApplicationRequest,
    ): Observable<JointAccountApplicationResponse> {
        // Send only the invited username. The shared interceptor adds CSRF,
        // and Spring validates the username and determines the applicant.
        return this.http.post<JointAccountApplicationResponse>(
            `${APPLICATIONS_URL}/joint`,
            { invitedUsername: request.invitedUsername },
            { context: new HttpContext().set(HANDLE_ERROR_INLINE, true) },
        )
    }
}
import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, throwError } from 'rxjs';
import { HANDLE_ERROR_INLINE } from '../../../core/interceptors/error.interceptor';
import { ApiError } from '../../../core/models/api-error.model';
import type {
  InvitationAction,
  InvitationDecision,
  PendingInvitation,
} from '../models/invitation.model';

const url = '/api/accounts/invitations';

function inlineErrors() {
  return { context: new HttpContext().set(HANDLE_ERROR_INLINE, true) };
}

function validId(id: number): boolean {
  return Number.isSafeInteger(id) && id > 0;
}

@Injectable({ providedIn: 'root' })
export class InvitationService {
  private readonly http = inject(HttpClient);

  getPendingInvitations() {
    return this.http.get<PendingInvitation[]>(url, inlineErrors()).pipe(
      map((rows) => {
        if (
          !Array.isArray(rows) ||
          rows.some(
            (row) =>
              !row ||
              !validId(row.accountId) ||
              !validId(row.applicantId) ||
              row.accountType !== 'JOINT' ||
              row.accountStatus !== 'PENDING' ||
              row.ownershipStatus !== 'INVITED' ||
              typeof row.applicantUsername !== 'string' ||
              !row.applicantUsername.trim() ||
              !Number.isFinite(Date.parse(row.invitedAt)),
          )
        ) {
          throw new ApiError(502, 'INVALID_RESPONSE', 'The invitation list could not be read.');
        }
        return rows;
      }),
    );
  }

  respond(accountId: number, action: InvitationAction) {
    if (!validId(accountId)) {
      return throwError(() => new ApiError(400, 'BAD_REQUEST', 'A valid account ID is required.'));
    }
    return this.http
      .post<InvitationDecision>(`${url}/${accountId}/${action}`, null, inlineErrors())
      .pipe(
        map((result) => {
          const expected = action === 'accept' ? 'ACCEPTED' : 'DECLINED';
          if (
            result?.accountId !== accountId ||
            result.ownershipStatus !== expected ||
            result.accountStatus !== 'PENDING' ||
            !validId(result.userId) ||
            !Number.isFinite(Date.parse(result.respondedAt))
          ) {
            throw new ApiError(
              502,
              'INVALID_RESPONSE',
              'The invitation response could not be verified.',
            );
          }
          return result;
        }),
      );
  }
}

export interface PendingInvitation {
  accountId: number;
  accountType: 'JOINT';
  accountStatus: 'PENDING';
  applicantId: number;
  applicantUsername: string;
  ownershipStatus: 'INVITED';
  invitedAt: string;
}

export type InvitationAction = 'accept' | 'decline';

export interface InvitationDecision {
  accountId: number;
  userId: number;
  ownershipStatus: 'ACCEPTED' | 'DECLINED';
  respondedAt: string;
  accountStatus: 'PENDING';
}

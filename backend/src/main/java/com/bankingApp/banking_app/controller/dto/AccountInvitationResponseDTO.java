package com.bankingApp.banking_app.controller.dto;

import java.time.OffsetDateTime;

public record AccountInvitationResponseDTO(
        Long accountId,
        String accountType,
        String accountStatus,
        Long applicantId,
        String applicantUsername,
        String ownershipStatus,
        OffsetDateTime invitedAt
) {
}

package com.bankingApp.banking_app.controller.dto;

import java.time.OffsetDateTime;

public record AccountInvitationDecisionResponseDTO(
        Long accountId,
        Long userId,
        String ownershipStatus,
        OffsetDateTime respondedAt,
        String accountStatus
) {
}

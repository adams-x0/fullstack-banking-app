package com.bankingApp.banking_app.controller.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record JointAccountApplicationResponseDTO(
        Long accountId,
        String accountType,
        String status,
        BigDecimal balance,
        Long applicantId,
        Long invitedUserId,
        OffsetDateTime appliedAt,
        String applicantOwnershipStatus,
        String invitedOwnershipStatus
) {
}

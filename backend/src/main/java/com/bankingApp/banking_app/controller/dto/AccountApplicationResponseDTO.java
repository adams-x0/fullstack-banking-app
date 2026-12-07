package com.bankingApp.banking_app.controller.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

public record AccountApplicationResponseDTO (
        Long accountId,
        String accountType,
        String status,
        BigDecimal balance,
        Long applicantId,
        OffsetDateTime appliedAt,
        String ownershipStatus
) {
}

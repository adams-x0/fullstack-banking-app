package com.bankingApp.banking_app.controller.dto;


import com.bankingApp.banking_app.repository.entity.AccountEntity;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.OffsetDateTime;


@Getter
@Setter
@AllArgsConstructor
public class AccountResponseDTO {

    private Long accountId;
    private String accountType;
    private BigDecimal balance;
    private String status;

    private OffsetDateTime appliedAt;
    private OffsetDateTime reviewedAt;

    private Long appliedBy;
    private Long reviewedBy;

    public static AccountResponseDTO from(AccountEntity account) {
        return new AccountResponseDTO(
                account.getAccountId(),
                account.getAccountType(),
                account.getBalance(),
                account.getStatus(),
                account.getAppliedAt(),
                account.getReviewedAt(),
                account.getAppliedBy().getUserId(),
//                A pending account legitimately has no reviewer.
                account.getReviewedBy() == null
                        ? null
                        : account.getReviewedBy().getUserId()
        );
    }
}
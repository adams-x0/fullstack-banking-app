package com.bankingApp.banking_app.controller.dto;

import lombok.*;

import java.math.BigDecimal;

@Getter
@Setter
@ToString
@NoArgsConstructor
@AllArgsConstructor

//The caller should supply amounts and account IDs, not the identity of the person performing the operation.
public class BankAccountTransactionDTO {
    private BigDecimal amount;
    private Long sourceAccountId;
    private Long destinationAccountId;

}
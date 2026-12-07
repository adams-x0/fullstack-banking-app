package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.controller.dto.BankAccountTransactionDTO;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.TransactionService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping({
        "/api/accounts",
        "/api/v1/bank/accounts"
})
public class TransactionController {

    private final TransactionService transactionService;

    public TransactionController(TransactionService transactionService) {
        this.transactionService = transactionService;
    }

    @PostMapping("/{accountId}/deposit")
    public AccountResponseDTO deposit(
            @PathVariable Long accountId,
            @RequestBody BankAccountTransactionDTO request,
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return transactionService.deposit(
                accountId,
                userId(principal),
                request.getAmount()
        );
    }

    @PostMapping("/{accountId}/withdraw")
    public AccountResponseDTO withdraw(
            @PathVariable Long accountId,
            @RequestBody BankAccountTransactionDTO request,
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return transactionService.withdraw(
                accountId,
                userId(principal),
                request.getAmount()
        );
    }

    @PostMapping("/transfer")
    public AccountResponseDTO transfer(
            @RequestBody BankAccountTransactionDTO request,
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return transactionService.transfer(
                request.getSourceAccountId(),
                request.getDestinationAccountId(),
                userId(principal),
                request.getAmount()
        );
    }

    private Long userId(BankUserPrincipal principal) {
        return principal == null ? null : principal.getUserId();
    }
}

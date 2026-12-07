package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.CustomerAccountService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/accounts")
public class CustomerAccountController {

    private final CustomerAccountService customerAccountService;

    public CustomerAccountController(CustomerAccountService customerAccountService) {
        this.customerAccountService = customerAccountService;
    }

    @GetMapping
    public List<AccountResponseDTO> getMyAccounts(
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return customerAccountService.getMyAccounts(
                principal == null ? null : principal.getUserId()
        );
    }

    @GetMapping("/{accountId}")
    public AccountResponseDTO getMyAccount(
            @PathVariable Long accountId,
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return customerAccountService.getMyAccount(
                principal == null ? null : principal.getUserId(),
                accountId
        );
    }
}

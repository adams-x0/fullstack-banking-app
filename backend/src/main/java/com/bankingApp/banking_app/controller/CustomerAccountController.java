package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.CustomerAccountService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
@RequestMapping("/api/accounts")
public class CustomerAccountController {

    private static final String EXPECTED_USER_HEADER = "X-Expected-User-Id";

    private final CustomerAccountService customerAccountService;

    public CustomerAccountController(CustomerAccountService customerAccountService) {
        this.customerAccountService = customerAccountService;
    }

    @GetMapping
    public List<AccountResponseDTO> getMyAccounts(
            @AuthenticationPrincipal BankUserPrincipal principal,
            @RequestHeader(value = EXPECTED_USER_HEADER, required = false) Long expectedUserId
    ) {
        return customerAccountService.getMyAccounts(
                verifiedUserId(principal, expectedUserId)
        );
    }

    @GetMapping("/{accountId}")
    public AccountResponseDTO getMyAccount(
            @PathVariable Long accountId,
            @AuthenticationPrincipal BankUserPrincipal principal,
            @RequestHeader(value= EXPECTED_USER_HEADER, required = false) Long expectedUserId
    ) {
        return customerAccountService.getMyAccount(
               verifiedUserId(principal, expectedUserId),
                accountId
        );
    }

    private Long verifiedUserId(BankUserPrincipal principal, Long expectedUserId) {
        Long authenticatedUserId = principal == null ? null : principal.getUserId();

//        The shared cookie may have changed after the UI verified /me.
//        Refuse to return account data for a different identity.
//        The header is optional for existing API clients. In every case the
//        service receives the authenticated principal's ID from Spring.
        if (expectedUserId != null && !expectedUserId.equals(authenticatedUserId)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "The browser session changed. Refresh before viewing accounts."
            );
        }

        return authenticatedUserId;
    }
}

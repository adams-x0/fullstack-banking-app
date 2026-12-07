package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.AccountApplicationResponseDTO;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.AccountApplicationService;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/accounts")
public class AccountApplicationController {

    private final AccountApplicationService applicationService;

    public AccountApplicationController(AccountApplicationService applicationService) {
        this.applicationService = applicationService;
    }

    @PostMapping("/applications/individual")
    @ResponseStatus(HttpStatus.CREATED)
    public AccountApplicationResponseDTO applyForIndividualAccount(
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
//        Never accept an applicant ID from the request body.
        Long userId = principal == null ? null : principal.getUserId();

        return applicationService.applyForIndividualAccount(userId);
    }
}

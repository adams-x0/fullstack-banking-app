package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.AccountInvitationDecisionResponseDTO;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.AccountInvitationDecisionService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/accounts/invitations")
public class AccountInvitationDecisionController {

    private final AccountInvitationDecisionService decisionService;

    public AccountInvitationDecisionController(AccountInvitationDecisionService decisionService) {
        this.decisionService = decisionService;
    }

    @PostMapping("/{accountId}/accept")
    public AccountInvitationDecisionResponseDTO accept(
            @PathVariable Long accountId,
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return decisionService.respond(
                principal == null ? null : principal.getUserId(),
                accountId,
                true
        );
    }

    @PostMapping("/{accountId}/decline")
    public AccountInvitationDecisionResponseDTO decline(
            @PathVariable Long accountId,
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return decisionService.respond(
                principal == null ? null : principal.getUserId(),
                accountId,
                false
        );
    }
}

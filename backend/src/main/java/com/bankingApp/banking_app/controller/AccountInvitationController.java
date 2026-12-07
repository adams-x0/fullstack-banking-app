package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.AccountInvitationResponseDTO;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.AccountInvitationService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/accounts/invitations")
public class AccountInvitationController {

    private final AccountInvitationService invitationService;

    public AccountInvitationController(AccountInvitationService invitationService) {
        this.invitationService = invitationService;
    }

    @GetMapping
    public List<AccountInvitationResponseDTO> getPendingInvitations(
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        Long userId = principal == null ? null : principal.getUserId();

        return invitationService.getPendingInvitations(userId);
    }

}

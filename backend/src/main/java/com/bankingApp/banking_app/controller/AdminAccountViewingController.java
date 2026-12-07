package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.AdminAccountViewingService;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/bank/accounts")
public class AdminAccountViewingController {

    private final AdminAccountViewingService viewingService;

    public AdminAccountViewingController(
            AdminAccountViewingService viewingService
    ) {
        this.viewingService = viewingService;
    }

    @GetMapping
    public List<AccountResponseDTO> getAllAccounts(
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return viewingService.getAllAccounts(userId(principal));
    }

    @GetMapping("/{accountId}")
    public AccountResponseDTO getAccount(
            @PathVariable Long accountId,
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return viewingService.getAccount(userId(principal), accountId);
    }

    private Long userId(BankUserPrincipal principal) {
        return principal == null ? null : principal.getUserId();
    }
}
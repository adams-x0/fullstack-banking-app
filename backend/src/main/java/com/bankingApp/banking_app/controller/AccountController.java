package com.bankingApp.banking_app.controller;


import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.controller.dto.BankAccountTransactionDTO;
import com.bankingApp.banking_app.controller.dto.CustomerAccountDTO;
import com.bankingApp.banking_app.controller.dto.ReviewAccountDTO;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.service.AccountService;
import com.bankingApp.banking_app.service.UserService;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

import com.bankingApp.banking_app.security.BankUserPrincipal;
import org.springframework.security.core.annotation.AuthenticationPrincipal;

@RestController
@RequestMapping("/api/v1/bank")
public class AccountController {

    private AccountService accountService;
    private UserService userService;

    public AccountController(AccountService studentService, UserService userService) {
        this.accountService = studentService;
        this.userService = userService;
    }


    @GetMapping("/customers")
    public ResponseEntity<List<CustomerAccountDTO>> customerWithAccountDetails(
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        Long authenticatedUserId =
                principal == null ? null : principal.getUserId();

        return ResponseEntity.ok(
                userService.findAllCustomersWithAccountsDetails(
                        authenticatedUserId
                )
        );
    }



    @PostMapping("/accounts/{accountId}/approve")
    public ResponseEntity<AccountResponseDTO> approveAccount(
            @PathVariable long accountId,
            @AuthenticationPrincipal BankUserPrincipal principal
            ) {

        AccountEntity account = accountService.approveAccount(
                accountId,
                principal.getUserId()
        );

        return ResponseEntity.ok(AccountResponseDTO.from(account));
    }


    @PostMapping("/accounts/{accountId}/deny")
    public ResponseEntity<AccountResponseDTO> denyAccount(
            @PathVariable long accountId,
            @AuthenticationPrincipal BankUserPrincipal principal
            ) {

        AccountEntity account = accountService.denyAccount(
                accountId,
                principal.getUserId()
        );

        return ResponseEntity.ok(AccountResponseDTO.from(account));
    }

    @PostMapping("/accounts/{accountId}/cancel")
    public ResponseEntity<AccountResponseDTO> cancelAccount(
            @PathVariable long accountId,
            @AuthenticationPrincipal BankUserPrincipal principal
            ) {

        AccountEntity account = accountService.cancelAccount(
                accountId,
                principal.getUserId()
        );
        return ResponseEntity.ok(AccountResponseDTO.from(account));
    }





}

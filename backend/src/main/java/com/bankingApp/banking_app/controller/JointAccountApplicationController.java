package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.JointAccountApplicationRequestDTO;
import com.bankingApp.banking_app.controller.dto.JointAccountApplicationResponseDTO;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.JointAccountApplicationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/accounts/applications")
public class JointAccountApplicationController {

    private final JointAccountApplicationService applicationService;

    public JointAccountApplicationController(
            JointAccountApplicationService applicationService
    ) {
        this.applicationService = applicationService;
    }

    @PostMapping("/joint")
    @ResponseStatus(HttpStatus.CREATED)
    public JointAccountApplicationResponseDTO apply(
            @AuthenticationPrincipal BankUserPrincipal principal,
            @Valid @RequestBody JointAccountApplicationRequestDTO request
    ) {
        Long userId = principal == null ? null : principal.getUserId();

        return applicationService.apply(
                userId,
                request.invitedUsername()
        );
    }
}

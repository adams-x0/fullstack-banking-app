package com.bankingApp.banking_app.controller.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record JointAccountApplicationRequestDTO(
        @NotBlank(message = "Invited customer's username is required.")
        @Size(
                max = 50,
                message = "Username must not exceed 50 characters."
        )
        String invitedUsername
) {
}

package com.bankingApp.banking_app.controller.dto;

import java.time.OffsetDateTime;

// Safe user information returned by the API.
// Passwords and password hashes are deliberately excluded.
public record UserResponseDTO (
        Long userId,
        String username,
        String firstName,
        String lastName,
        String email,
        String role,
        OffsetDateTime createdAt
){
}

//        The service will build UserResponse from the saved BankUserEntity, including its generated ID and creation timestamp.
package com.bankingApp.banking_app.controller.dto;

// Never include the password or password hash in an API response.
public record LoginResponseDTO (
        Long userId,
        String username,
        String role
){
}

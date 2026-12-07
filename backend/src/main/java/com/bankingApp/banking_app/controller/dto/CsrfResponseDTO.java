package com.bankingApp.banking_app.controller.dto;

// The client sends this token using the returned header name.
public record CsrfResponseDTO(
        String headerName,
        String token
) {
}

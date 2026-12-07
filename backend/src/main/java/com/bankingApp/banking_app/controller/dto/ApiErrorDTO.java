package com.bankingApp.banking_app.controller.dto;

import java.util.Map;

// Standard API error response returned by exception handlers.
// fieldErrors contains validation errors keyed by field name
// Never include rejected values: they could contain passwords.
public record ApiErrorDTO(
    String code,
    String message,
    Map<String, String> fieldErrors
) {
}

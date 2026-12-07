package com.bankingApp.banking_app.controller.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

// Used a record for RegisterRequestDTO because it is an immutable data carrier. Records automatically generate the constructor, accessors, equals, hashCode, and toString, which reduces boilerplate. Since a DTO only transports data and doesn't require mutable state, a record is a good fit.

// Only fields a customer is allowed to provide during registration.
// The service assigns the role and hashes the password.
public record RegisterRequestDTO (
    @NotBlank(message = "Username is required.")
    @Size(max = 50, message = "Username must not exceed 50 characters.")
    String username,

    @NotBlank(message = "Password is required.")
    @Size(
            min = 8,
            max = 128,
            message = "Password must contain 8 to 128 characters."
    )
    @Pattern(
            regexp = "(?s)^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).*$",
            message = "Password must contain an uppercase letter, "
                    + "a lowercase letter, and a digit."
    )
    String password,

    @NotBlank(message = "First name is required.")
    @Size(max = 100, message = "First name must not exceed 100 characters.")
    String firstName,

    @NotBlank(message = "Last name is required.")
    @Size(max = 100, message = "Last name must not exceed 100 characters.")
    String lastName,

    @NotBlank(message = "Email is required.")
    @Email(message = "Email must be valid.")
    @Size(max = 254, message = "Email must not exceed 254 characters.")
    String email

){
}

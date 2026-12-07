package com.bankingApp.banking_app.security;

// Custom authenticated user stored by Spring Security.
// Extends Spring's User so we inherit username, password,
// authorities, and credential-erasure support.

// Internal authentication object. Never return it as an API response.
// Inheriting from User preserves Spring's credential-erasure support.

import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;

import java.util.List;

public class BankUserPrincipal extends User {

    // Serialization version identifier
    private static final long serialVersionUID = 1l;

    // Database ID of the authenticated user.
    // User already stores username/password/authorities,
    // but not the application's user ID.
    private final Long userId;

    public BankUserPrincipal(
            Long userId,
            String username,
            String passwordHash,
            String role
    ) {
        // Initialize the inherited User portion of the object.
        // Spring Security will store these values internally.
        super(
                username,
                passwordHash,
                List.of(new SimpleGrantedAuthority("ROLE_" + role))
        );
        // Store application-specific data not provided by User.
        this.userId = userId;
    }

    // Allows access to the database ID of the authenticated user.
    public Long getUserId() {
        return userId;
    }
}

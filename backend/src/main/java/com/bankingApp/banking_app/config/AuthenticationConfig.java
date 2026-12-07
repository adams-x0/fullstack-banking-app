package com.bankingApp.banking_app.config;

import com.bankingApp.banking_app.service.BankUserDetailsService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class AuthenticationConfig {

    @Bean
    public AuthenticationManager authenticationManager(
            BankUserDetailsService userDetailsService,
            PasswordEncoder passwordEncoder
    ) {
        // Authenticates usernames and passwords using the database.
//        Loads the user and verifies the supplied password
//        against the stored hash.
        DaoAuthenticationProvider provider =
                new DaoAuthenticationProvider(userDetailsService);

        // Compares the submitted password with the stored hash.
        provider.setPasswordEncoder(passwordEncoder);

//        Return the same generic error for an unknown username
//        and an incorrect password.
        provider.setHideUserNotFoundExceptions(true);

        return new ProviderManager(provider);
    }
}

// Configures Spring Security authentication using database-backed users,
// password hashing, and generic login failure messages.
package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;

import com.bankingApp.banking_app.security.BankUserPrincipal;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

//This class is the bridge between Spring Security and your database user.

@Service
public class BankUserDetailsService implements UserDetailsService {

    // Repository used to load users from the database.
    private final UserRepository userRepository;

    public BankUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public BankUserPrincipal loadUserByUsername(String username) {

        // Spring Security provides a username.
        // Look up the corresponding user record.
        BankUserEntity user = userRepository.findByUsername(username)
                .orElseThrow(() ->
                        new UsernameNotFoundException("Invalid credentials.")

                );

        // Create the authenticated principal that Spring Security
        // will store in the SecurityContext.
        //
        // Use the stored password hash from the database.
        // Never hash the password again here.
        return new BankUserPrincipal(
                user.getUserId(),
                user.getUsername(),
                user.getPasswordHash(),
                user.getRole()
        );
    }
}

//BankUserDetailsService loads a user from the database and converts the BankUserEntity into a BankUserPrincipal that Spring Security can use for authentication and authorization.

//This service loads authentication information. It does not itself verify passwords or create a logged-in session.
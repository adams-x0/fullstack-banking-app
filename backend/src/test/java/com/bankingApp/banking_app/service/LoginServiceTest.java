package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.config.AuthenticationConfig;
import com.bankingApp.banking_app.controller.dto.LoginRequestDTO;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class LoginServiceTest {

    private static final String USERNAME = "adams";
    private static final String PASSWORD = "StrongPassword123";
    private static final String PASSWORD_HASH = "stored-password-hash";

    private UserRepository userRepository;
    private PasswordEncoder passwordEncoder;
    private LoginService loginService;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        passwordEncoder = mock(PasswordEncoder.class);

        // Spring's provider creates a dummy hash as part of its
        // timing-attack mitigation for unknown usernames.
        when(passwordEncoder.encode(anyString()))
                .thenReturn("dummy-password-hash");

        BankUserDetailsService userDetailsService =
                new BankUserDetailsService(userRepository);

        AuthenticationManager authenticationManager =
                new AuthenticationConfig().authenticationManager(
                        userDetailsService,
                        passwordEncoder
                );

        loginService = new LoginService(authenticationManager);
    }

    @ParameterizedTest
    @ValueSource(strings = {"CUSTOMER", "EMPLOYEE", "ADMIN"})
    void loginAuthenticatesUserWithTheirStoredRole(String role) {
        BankUserEntity user = createUser(role);

        when(userRepository.findByUsername(USERNAME))
                .thenReturn(Optional.of(user));

        when(passwordEncoder.matches(PASSWORD, PASSWORD_HASH))
                .thenReturn(true);

        Authentication authentication = loginService.login(
                new LoginRequestDTO(USERNAME, PASSWORD)
        );

        BankUserPrincipal principal = assertInstanceOf(
                BankUserPrincipal.class,
                authentication.getPrincipal()
        );

        assertAll(
                () -> assertTrue(authentication.isAuthenticated()),
                () -> assertEquals(USERNAME, authentication.getName()),
                () -> assertEquals(Long.valueOf(1L), principal.getUserId()),

                () -> assertTrue(
                        authentication.getAuthorities().stream()
                                .anyMatch(authority ->
                                        authority.getAuthority()
                                                .equals("ROLE_" + role)
                                )
                ),

                // ProviderManager erases credentials after authentication.
                () -> assertNull(authentication.getCredentials()),
                () -> assertNull(principal.getPassword())
        );

        verify(passwordEncoder).matches(PASSWORD, PASSWORD_HASH);
        verify(userRepository).findByUsername(USERNAME);

        // Login reads the user; it must not save or modify user records.
        verifyNoMoreInteractions(userRepository);
    }

    @Test
    void loginRejectsIncorrectPassword() {
        when(userRepository.findByUsername(USERNAME))
                .thenReturn(Optional.of(createUser("CUSTOMER")));

        when(passwordEncoder.matches("WrongPassword123", PASSWORD_HASH))
                .thenReturn(false);

        assertThrows(
                BadCredentialsException.class,
                () -> loginService.login(
                        new LoginRequestDTO(USERNAME, "WrongPassword123")
                )
        );

        verify(passwordEncoder)
                .matches("WrongPassword123", PASSWORD_HASH);

        verify(userRepository).findByUsername(USERNAME);
        verifyNoMoreInteractions(userRepository);
    }

    @Test
    void loginRejectsUnknownUsernameAsBadCredentials() {
        when(userRepository.findByUsername("unknown"))
                .thenReturn(Optional.empty());

        // Unknown users and incorrect passwords use the same exception type.
        assertThrows(
                BadCredentialsException.class,
                () -> loginService.login(
                        new LoginRequestDTO("unknown", PASSWORD)
                )
        );

        verify(userRepository).findByUsername("unknown");
        verifyNoMoreInteractions(userRepository);
    }

    @Test
    void loginReportsDatabaseFailureAsAuthenticationServiceFailure() {
        DataAccessResourceFailureException databaseFailure =
                new DataAccessResourceFailureException(
                        "Database unavailable"
                );

        when(userRepository.findByUsername(USERNAME))
                .thenThrow(databaseFailure);

        AuthenticationServiceException exception = assertThrows(
                AuthenticationServiceException.class,
                () -> loginService.login(
                        new LoginRequestDTO(USERNAME, PASSWORD)
                )
        );

        // Preserve the cause internally for diagnosis.
        // GlobalExceptionHandler sends a generic 503 response to the client.
        assertSame(databaseFailure, exception.getCause());

        verify(passwordEncoder, never())
                .matches(anyString(), anyString());

        verify(userRepository).findByUsername(USERNAME);
        verifyNoMoreInteractions(userRepository);
    }

    private BankUserEntity createUser(String role) {
        BankUserEntity user = new BankUserEntity(
                USERNAME,
                PASSWORD_HASH,
                "Adams",
                "Ubini",
                "adams@example.com"
        );

        user.setUserId(1L);
        user.setRole(role);

        return user;
    }
}
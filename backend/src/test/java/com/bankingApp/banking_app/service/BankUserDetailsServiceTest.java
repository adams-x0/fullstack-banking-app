package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import com.bankingApp.banking_app.security.BankUserPrincipal;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UsernameNotFoundException;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BankUserDetailsServiceTest {

    private UserRepository userRepository;
    private BankUserDetailsService userDetailsService;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        userDetailsService = new BankUserDetailsService(userRepository);
    }

    @ParameterizedTest(name = "Load user with role {0}")
    @ValueSource(strings = {"CUSTOMER", "EMPLOYEE", "ADMIN"})
    void loadsUserIdentityHashAndRole(String role) {
        // Arrange
        BankUserEntity user = new BankUserEntity(
                "adams",
                "stored-password-hash",
                "Adams",
                "Ubini",
                "adams@example.com"
        );

        user.setUserId(1L);
        user.setRole(role);

        when(userRepository.findByUsername("adams"))
                .thenReturn(Optional.of(user));

        // Act
        BankUserPrincipal principal =
                userDetailsService.loadUserByUsername("adams");

        // Assert
        List<String> authorities = principal.getAuthorities()
                .stream()
                .map(GrantedAuthority::getAuthority)
                .toList();

        assertAll(
                () -> assertEquals(
                        Long.valueOf(1L),
                        principal.getUserId()
                ),
                () -> assertEquals("adams", principal.getUsername()),
                () -> assertEquals(
                        "stored-password-hash",
                        principal.getPassword()
                ),
                () -> assertEquals(
                        List.of("ROLE_" + role),
                        authorities
                )
        );

        verify(userRepository).findByUsername("adams");
        verifyNoMoreInteractions(userRepository);
    }

    @Test
    void rejectsUnknownUsername() {
        // Arrange
        when(userRepository.findByUsername("missing"))
                .thenReturn(Optional.empty());

        // Act
        UsernameNotFoundException exception = assertThrows(
                UsernameNotFoundException.class,
                () -> userDetailsService.loadUserByUsername("missing")
        );

        // Assert
        assertEquals("Invalid credentials.", exception.getMessage());

        verify(userRepository).findByUsername("missing");
        verifyNoMoreInteractions(userRepository);
    }

    @Test
    void preservesDatabaseFailure() {
        // Arrange
        DataAccessResourceFailureException databaseFailure =
                new DataAccessResourceFailureException(
                        "Database unavailable"
                );

        when(userRepository.findByUsername("adams"))
                .thenThrow(databaseFailure);

        // Act
        DataAccessResourceFailureException exception = assertThrows(
                DataAccessResourceFailureException.class,
                () -> userDetailsService.loadUserByUsername("adams")
        );

        // Assert: a database outage is not an unknown username.
        assertSame(databaseFailure, exception);

        verify(userRepository).findByUsername("adams");
        verifyNoMoreInteractions(userRepository);
    }
}
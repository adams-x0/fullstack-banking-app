package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.RegisterRequestDTO;
import com.bankingApp.banking_app.controller.dto.UserResponseDTO;
import com.bankingApp.banking_app.exception.DuplicateUsernameException;
import com.bankingApp.banking_app.exception.PasswordCheckUnavailableException;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;

import org.hibernate.exception.ConstraintViolationException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.password.CompromisedPasswordChecker;
import org.springframework.security.authentication.password.CompromisedPasswordDecision;
import org.springframework.security.authentication.password.CompromisedPasswordException;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.OffsetDateTime;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class RegistrationServiceTest {

    private static final String USERNAME = "adams";
    private static final String PASSWORD = "StrongPassword123";
    private static final String HASH = "encoded-password";

    private UserRepository userRepository;
    private PasswordEncoder passwordEncoder;
    private CompromisedPasswordChecker compromisedPasswordChecker;

    private RegistrationService registrationService;
    private RegisterRequestDTO request;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        passwordEncoder = mock(PasswordEncoder.class);
        compromisedPasswordChecker = mock(CompromisedPasswordChecker.class);

        registrationService = new RegistrationService(
                userRepository,
                passwordEncoder,
                compromisedPasswordChecker
        );

        request = new RegisterRequestDTO(
                USERNAME,
                PASSWORD,
                "Adams",
                "Ubini",
                "adams@example.com"
        );
    }

    @Test
    void registerSavesCustomerWithHashedPassword() {
        // Arrange
        allowRegistration();

        OffsetDateTime createdAt =
                OffsetDateTime.parse("2026-11-24T12:00:00Z");

        // Simulate generated persistence values without a real database.
        when(userRepository.saveAndFlush(any(BankUserEntity.class)))
                .thenAnswer(invocation -> {
                    BankUserEntity user = invocation.getArgument(0);
                    user.setUserId(1L);
                    user.setCreatedAt(createdAt);
                    return user;
                });

        // Act
        UserResponseDTO response = registrationService.register(request);

        // Assert: inspect the entity submitted for persistence.
        ArgumentCaptor<BankUserEntity> captor =
                ArgumentCaptor.forClass(BankUserEntity.class);

        verify(userRepository).saveAndFlush(captor.capture());

        BankUserEntity savedUser = captor.getValue();

        assertAll(
                () -> assertEquals(USERNAME, savedUser.getUsername()),
                () -> assertEquals(HASH, savedUser.getPasswordHash()),
                () -> assertNotEquals(PASSWORD, savedUser.getPasswordHash()),
                () -> assertEquals("Adams", savedUser.getFirstName()),
                () -> assertEquals("Ubini", savedUser.getLastName()),
                () -> assertEquals(
                        "adams@example.com",
                        savedUser.getEmail()
                ),
                () -> assertEquals("CUSTOMER", savedUser.getRole()),
                () -> assertEquals(Long.valueOf(1L), response.userId()),
                () -> assertEquals(USERNAME, response.username()),
                () -> assertEquals("Adams", response.firstName()),
                () -> assertEquals("Ubini", response.lastName()),
                () -> assertEquals("adams@example.com", response.email()),
                () -> assertEquals("CUSTOMER", response.role()),
                () -> assertEquals(createdAt, response.createdAt())
        );

        // Verify password checking happens before hashing and persistence.
        InOrder order = inOrder(
                userRepository,
                compromisedPasswordChecker,
                passwordEncoder
        );

        order.verify(userRepository).existsByUsername(USERNAME);
        order.verify(compromisedPasswordChecker).check(PASSWORD);
        order.verify(passwordEncoder).encode(PASSWORD);
        order.verify(userRepository).saveAndFlush(any(BankUserEntity.class));
    }

    @Test
    void registerRejectsDuplicateUsername() {
        // Arrange
        when(userRepository.existsByUsername(USERNAME)).thenReturn(true);

        // Act
        DuplicateUsernameException exception = assertThrows(
                DuplicateUsernameException.class,
                () -> registrationService.register(request)
        );

        // Assert
        assertEquals("Username is already taken.", exception.getMessage());

        verify(userRepository).existsByUsername(USERNAME);
        verifyNoMoreInteractions(userRepository);
        verifyNoInteractions(compromisedPasswordChecker, passwordEncoder);
    }

    @Test
    void registerRejectsCompromisedPassword() {
        // Arrange
        when(userRepository.existsByUsername(USERNAME)).thenReturn(false);

        when(compromisedPasswordChecker.check(PASSWORD))
                .thenReturn(new CompromisedPasswordDecision(true));

        // Act
        CompromisedPasswordException exception = assertThrows(
                CompromisedPasswordException.class,
                () -> registrationService.register(request)
        );

        // Assert
        assertEquals(
                "This password has appeared in a data breach. "
                        + "Please choose a different password.",
                exception.getMessage()
        );

        verify(compromisedPasswordChecker).check(PASSWORD);
        verifyNoInteractions(passwordEncoder);

        verify(userRepository).existsByUsername(USERNAME);
        verifyNoMoreInteractions(userRepository);
    }

    @ParameterizedTest(name = "Username conflict with extra wrapper = {0}")
    @ValueSource(booleans = {false, true})
    void registerTranslatesUsernameConflictDuringInsert(
            boolean extraWrapper
    ) {
        // Arrange
        allowRegistration();

        ConstraintViolationException violation =
                constraintViolation("uq_bank_users_username");

        Throwable cause = extraWrapper
                ? new RuntimeException("Persistence wrapper", violation)
                : violation;

        DataIntegrityViolationException databaseFailure =
                new DataIntegrityViolationException("Insert failed", cause);

        when(userRepository.saveAndFlush(any(BankUserEntity.class)))
                .thenThrow(databaseFailure);

        // Act
        DuplicateUsernameException exception = assertThrows(
                DuplicateUsernameException.class,
                () -> registrationService.register(request)
        );

        // Assert
        assertEquals("Username is already taken.", exception.getMessage());
        assertSame(databaseFailure, exception.getCause());

        // No retry after the rejected insert.
        verify(userRepository, times(1))
                .saveAndFlush(any(BankUserEntity.class));
    }

    @ParameterizedTest(name = "Unrelated constraint = {0}")
    @NullSource
    @ValueSource(strings = {
            "ck_bank_users_role",
            "ck_bank_users_email"
    })
    void registerPreservesUnrelatedConstraintFailure(
            String constraintName
    ) {
        // Arrange
        allowRegistration();

        DataIntegrityViolationException databaseFailure =
                new DataIntegrityViolationException(
                        "Insert failed",
                        constraintViolation(constraintName)
                );

        when(userRepository.saveAndFlush(any(BankUserEntity.class)))
                .thenThrow(databaseFailure);

        // Act
        DataIntegrityViolationException exception = assertThrows(
                DataIntegrityViolationException.class,
                () -> registrationService.register(request)
        );

        // Assert: preserve the original exception, not a username message.
        assertSame(databaseFailure, exception);
    }

    @Test
    void registerPreservesIntegrityFailureWithoutConstraintDetails() {
        // Arrange
        allowRegistration();

        DataIntegrityViolationException databaseFailure =
                new DataIntegrityViolationException("Insert failed");

        when(userRepository.saveAndFlush(any(BankUserEntity.class)))
                .thenThrow(databaseFailure);

        // Act
        DataIntegrityViolationException exception = assertThrows(
                DataIntegrityViolationException.class,
                () -> registrationService.register(request)
        );

        // Assert
        assertSame(databaseFailure, exception);
    }

    @Test
    void registerStopsWhenPasswordCheckerThrows() {
        // Arrange
        when(userRepository.existsByUsername(USERNAME)).thenReturn(false);

        PasswordCheckUnavailableException checkerFailure =
                new PasswordCheckUnavailableException ();

        when(compromisedPasswordChecker.check(PASSWORD))
                .thenThrow(checkerFailure);

        // Act
        PasswordCheckUnavailableException exception = assertThrows(
                PasswordCheckUnavailableException.class,
                () -> registrationService.register(request)
        );

        // Assert: no hashing or insertion after an unavailable check.
        assertSame(checkerFailure, exception);
        verifyNoInteractions(passwordEncoder);

        verify(userRepository).existsByUsername(USERNAME);
        verifyNoMoreInteractions(userRepository);
    }

    @Test
    void registerStopsWhenPasswordEncodingFails() {
        // Arrange
        when(userRepository.existsByUsername(USERNAME)).thenReturn(false);

        when(compromisedPasswordChecker.check(PASSWORD))
                .thenReturn(new CompromisedPasswordDecision(false));

        IllegalStateException encodingFailure =
                new IllegalStateException("Password encoding failed");

        when(passwordEncoder.encode(PASSWORD)).thenThrow(encodingFailure);

        // Act
        IllegalStateException exception = assertThrows(
                IllegalStateException.class,
                () -> registrationService.register(request)
        );

        // Assert
        assertSame(encodingFailure, exception);

        verify(userRepository).existsByUsername(USERNAME);
        verifyNoMoreInteractions(userRepository);
    }

    @Test
    void registerStopsWhenUsernameLookupFails() {
        // Arrange
        DataAccessResourceFailureException databaseFailure =
                new DataAccessResourceFailureException("Database unavailable");

        when(userRepository.existsByUsername(USERNAME))
                .thenThrow(databaseFailure);

        // Act
        DataAccessResourceFailureException exception = assertThrows(
                DataAccessResourceFailureException.class,
                () -> registrationService.register(request)
        );

        // Assert
        assertSame(databaseFailure, exception);
        verifyNoInteractions(compromisedPasswordChecker, passwordEncoder);

        verify(userRepository).existsByUsername(USERNAME);
        verifyNoMoreInteractions(userRepository);
    }

    @Test
    void registerPreservesDatabaseConnectionFailureDuringInsert() {
        // Arrange
        allowRegistration();

        DataAccessResourceFailureException databaseFailure =
                new DataAccessResourceFailureException("Connection lost");

        when(userRepository.saveAndFlush(any(BankUserEntity.class)))
                .thenThrow(databaseFailure);

        // Act
        DataAccessResourceFailureException exception = assertThrows(
                DataAccessResourceFailureException.class,
                () -> registrationService.register(request)
        );

        // Assert
        assertSame(databaseFailure, exception);
        verify(userRepository, times(1))
                .saveAndFlush(any(BankUserEntity.class));
    }

    // Shared setup for tests that reach the persistence step.
    private void allowRegistration() {
        when(userRepository.existsByUsername(USERNAME)).thenReturn(false);

        when(compromisedPasswordChecker.check(PASSWORD))
                .thenReturn(new CompromisedPasswordDecision(false));

        when(passwordEncoder.encode(PASSWORD)).thenReturn(HASH);
    }

    // Simulate Hibernate identifying a violated database constraint.
    private ConstraintViolationException constraintViolation(String name) {
        ConstraintViolationException violation =
                mock(ConstraintViolationException.class);

        when(violation.getConstraintName()).thenReturn(name);

        return violation;
    }
}
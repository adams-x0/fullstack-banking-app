package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountApplicationResponseDTO;
import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerId;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AccountApplicationServiceTest {

    private UserRepository userRepository;
    private AccountRepository accountRepository;
    private AccountOwnerRepository ownerRepository;

    private AccountApplicationService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        accountRepository = mock(AccountRepository.class);
        ownerRepository = mock(AccountOwnerRepository.class);

        service = new AccountApplicationService(
                userRepository,
                accountRepository,
                ownerRepository
        );
    }

    @Test
    void createsPendingIndividualAccountWithAcceptedOwnership() {
        BankUserEntity customer = customer();

        when(userRepository.findById(1L))
                .thenReturn(Optional.of(customer));

        stubAccountSave();

        AccountApplicationResponseDTO response =
                service.applyForIndividualAccount(1L);

        ArgumentCaptor<AccountEntity> accountCaptor =
                ArgumentCaptor.forClass(AccountEntity.class);

        ArgumentCaptor<AccountOwnerEntity> ownerCaptor =
                ArgumentCaptor.forClass(AccountOwnerEntity.class);

        // Verify that eligibility is checked before either write,
        // and that the account is saved before its ownership record.
        InOrder order = inOrder(
                userRepository,
                accountRepository,
                ownerRepository
        );

        order.verify(userRepository).findById(1L);
        order.verify(accountRepository).save(accountCaptor.capture());
        order.verify(ownerRepository).saveAndFlush(ownerCaptor.capture());

        AccountEntity account = accountCaptor.getValue();
        AccountOwnerEntity ownership = ownerCaptor.getValue();

        assertAll(
                () -> assertEquals("INDIVIDUAL", account.getAccountType()),
                () -> assertEquals("PENDING", account.getStatus()),
                () -> assertEquals(
                        new BigDecimal("0.00"),
                        account.getBalance()
                ),
                () -> assertSame(customer, account.getAppliedBy()),
                () -> assertNotNull(account.getAppliedAt()),

                // A new application has not been reviewed or cancelled.
                () -> assertNull(account.getReviewedBy()),
                () -> assertNull(account.getReviewedAt()),
                () -> assertNull(account.getCancelledBy()),
                () -> assertNull(account.getCancelledAt()),

                () -> assertSame(account, ownership.getAccount()),
                () -> assertSame(customer, ownership.getUser()),
                () -> assertEquals(
                        new AccountOwnerId(100L, 1L),
                        ownership.getId()
                ),
                () -> assertEquals(
                        "ACCEPTED",
                        ownership.getOwnershipStatus()
                ),
                () -> assertEquals(
                        account.getAppliedAt(),
                        ownership.getInvitedAt()
                ),
                () -> assertEquals(
                        ownership.getInvitedAt(),
                        ownership.getRespondedAt()
                ),

                () -> assertEquals(Long.valueOf(100L), response.accountId()),
                () -> assertEquals("INDIVIDUAL", response.accountType()),
                () -> assertEquals("PENDING", response.status()),
                () -> assertEquals(
                        new BigDecimal("0.00"),
                        response.balance()
                ),
                () -> assertEquals(Long.valueOf(1L), response.applicantId()),
                () -> assertEquals(account.getAppliedAt(), response.appliedAt()),
                () -> assertEquals("ACCEPTED", response.ownershipStatus())
        );

        verifyNoMoreInteractions(
                userRepository,
                accountRepository,
                ownerRepository
        );
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(longs = {0L, -1L})
    void rejectsInvalidAuthenticatedUserId(Long userId) {
        assertThrows(
                AccessDeniedException.class,
                () -> service.applyForIndividualAccount(userId)
        );

        verifyNoInteractions(
                userRepository,
                accountRepository,
                ownerRepository
        );
    }

    @Test
    void rejectsUserWhoNoLongerExists() {
        when(userRepository.findById(1L))
                .thenReturn(Optional.empty());

        assertThrows(
                AccessDeniedException.class,
                () -> service.applyForIndividualAccount(1L)
        );

        verify(userRepository).findById(1L);
        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"EMPLOYEE", "ADMIN", "UNKNOWN"})
    void rejectsUsersWithoutCustomerRole(String role) {
        BankUserEntity user = customer();
        user.setRole(role);

        when(userRepository.findById(1L))
                .thenReturn(Optional.of(user));

        assertThrows(
                AccessDeniedException.class,
                () -> service.applyForIndividualAccount(1L)
        );

        verify(userRepository).findById(1L);
        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void stopsIfUserLookupFails() {
        DataAccessResourceFailureException failure =
                new DataAccessResourceFailureException(
                        "Database unavailable"
                );

        when(userRepository.findById(1L)).thenThrow(failure);

        DataAccessResourceFailureException actual = assertThrows(
                DataAccessResourceFailureException.class,
                () -> service.applyForIndividualAccount(1L)
        );

        assertSame(failure, actual);
        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void doesNotCreateOwnershipWhenAccountSaveFails() {
        when(userRepository.findById(1L))
                .thenReturn(Optional.of(customer()));

        DataIntegrityViolationException failure =
                new DataIntegrityViolationException(
                        "Account insert failed"
                );

        when(accountRepository.save(any(AccountEntity.class)))
                .thenThrow(failure);

        DataIntegrityViolationException actual = assertThrows(
                DataIntegrityViolationException.class,
                () -> service.applyForIndividualAccount(1L)
        );

        assertSame(failure, actual);
        verifyNoInteractions(ownerRepository);
    }

    @Test
    void propagatesOwnershipFailureSoTransactionCanRollBack() {
        when(userRepository.findById(1L))
                .thenReturn(Optional.of(customer()));

        stubAccountSave();

        DataIntegrityViolationException failure =
                new DataIntegrityViolationException(
                        "Ownership insert failed"
                );

        when(ownerRepository.saveAndFlush(any(AccountOwnerEntity.class)))
                .thenThrow(failure);

        DataIntegrityViolationException actual = assertThrows(
                DataIntegrityViolationException.class,
                () -> service.applyForIndividualAccount(1L)
        );

        assertSame(failure, actual);

        verify(accountRepository).save(any(AccountEntity.class));
        verify(ownerRepository)
                .saveAndFlush(any(AccountOwnerEntity.class));
    }

    private void stubAccountSave() {
        when(accountRepository.save(any(AccountEntity.class)))
                .thenAnswer(invocation -> {
                    AccountEntity account = invocation.getArgument(0);
                    account.setAccountId(100L);
                    return account;
                });
    }

    private BankUserEntity customer() {
        BankUserEntity user = new BankUserEntity(
                "adams",
                "stored-password-hash",
                "Adams",
                "Ubini",
                "adams@example.com"
        );

        user.setUserId(1L);
        user.setRole("CUSTOMER");

        return user;
    }
}
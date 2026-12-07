package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.JointAccountApplicationResponseDTO;
import com.bankingApp.banking_app.exception.BadRequestException;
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
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;

class JointAccountApplicationServiceTest {

    private UserRepository userRepository;
    private AccountRepository accountRepository;
    private AccountOwnerRepository ownerRepository;

    private JointAccountApplicationService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        accountRepository = mock(AccountRepository.class);
        ownerRepository = mock(AccountOwnerRepository.class);

        service = new JointAccountApplicationService(
                userRepository,
                accountRepository,
                ownerRepository
        );
    }

    @Test
    void createsPendingJointAccountWithTwoDifferentOwnershipStates() {
        BankUserEntity applicant = user(1L, "adams", "CUSTOMER");
        BankUserEntity invited = user(2L, "second_customer", "CUSTOMER");

        when(userRepository.findById(1L))
                .thenReturn(Optional.of(applicant));

        when(userRepository.findByUsername("second_customer"))
                .thenReturn(Optional.of(invited));

        stubAccountSave();

        List<AccountOwnerEntity> savedOwnerships = new ArrayList<>();

        when(ownerRepository.saveAllAndFlush(anyList()))
                .thenAnswer(invocation -> {
                    List<AccountOwnerEntity> owners =
                            invocation.getArgument(0);

                    savedOwnerships.addAll(owners);
                    return owners;
                });

        JointAccountApplicationResponseDTO response =
                service.apply(1L, "second_customer");

        ArgumentCaptor<AccountEntity> accountCaptor =
                ArgumentCaptor.forClass(AccountEntity.class);

        InOrder order = inOrder(
                userRepository,
                accountRepository,
                ownerRepository
        );

        order.verify(userRepository).findById(1L);
        order.verify(userRepository).findByUsername("second_customer");
        order.verify(accountRepository).save(accountCaptor.capture());
        order.verify(ownerRepository).saveAllAndFlush(anyList());

        AccountEntity account = accountCaptor.getValue();

        assertEquals(2, savedOwnerships.size());

        AccountOwnerEntity applicantOwnership = savedOwnerships.stream()
                .filter(owner -> owner.getUser().getUserId().equals(1L))
                .findFirst()
                .orElseThrow();

        AccountOwnerEntity invitedOwnership = savedOwnerships.stream()
                .filter(owner -> owner.getUser().getUserId().equals(2L))
                .findFirst()
                .orElseThrow();

        assertAll(
                () -> assertEquals("JOINT", account.getAccountType()),
                () -> assertEquals("PENDING", account.getStatus()),
                () -> assertEquals(
                        new BigDecimal("0.00"),
                        account.getBalance()
                ),
                () -> assertSame(applicant, account.getAppliedBy()),
                () -> assertNotNull(account.getAppliedAt()),
                () -> assertNull(account.getReviewedBy()),
                () -> assertNull(account.getReviewedAt()),
                () -> assertNull(account.getCancelledBy()),
                () -> assertNull(account.getCancelledAt()),

                () -> assertSame(account, applicantOwnership.getAccount()),
                () -> assertSame(applicant, applicantOwnership.getUser()),
                () -> assertEquals(
                        new AccountOwnerId(100L, 1L),
                        applicantOwnership.getId()
                ),
                () -> assertEquals(
                        "ACCEPTED",
                        applicantOwnership.getOwnershipStatus()
                ),
                () -> assertEquals(
                        account.getAppliedAt(),
                        applicantOwnership.getInvitedAt()
                ),
                () -> assertEquals(
                        account.getAppliedAt(),
                        applicantOwnership.getRespondedAt()
                ),

                () -> assertSame(account, invitedOwnership.getAccount()),
                () -> assertSame(invited, invitedOwnership.getUser()),
                () -> assertEquals(
                        new AccountOwnerId(100L, 2L),
                        invitedOwnership.getId()
                ),
                () -> assertEquals(
                        "INVITED",
                        invitedOwnership.getOwnershipStatus()
                ),
                () -> assertEquals(
                        account.getAppliedAt(),
                        invitedOwnership.getInvitedAt()
                ),
                () -> assertNull(invitedOwnership.getRespondedAt()),

                () -> assertEquals(Long.valueOf(100L), response.accountId()),
                () -> assertEquals("JOINT", response.accountType()),
                () -> assertEquals("PENDING", response.status()),
                () -> assertEquals(
                        new BigDecimal("0.00"),
                        response.balance()
                ),
                () -> assertEquals(Long.valueOf(1L), response.applicantId()),
                () -> assertEquals(Long.valueOf(2L), response.invitedUserId()),
                () -> assertEquals(
                        account.getAppliedAt(),
                        response.appliedAt()
                ),
                () -> assertEquals(
                        "ACCEPTED",
                        response.applicantOwnershipStatus()
                ),
                () -> assertEquals(
                        "INVITED",
                        response.invitedOwnershipStatus()
                )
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
    void rejectsInvalidAuthenticatedId(Long id) {
        assertThrows(
                AccessDeniedException.class,
                () -> service.apply(id, "second_customer")
        );

        verifyNoInteractions(
                userRepository,
                accountRepository,
                ownerRepository
        );
    }

    @Test
    void rejectsMissingApplicant() {
        when(userRepository.findById(1L))
                .thenReturn(Optional.empty());

        assertThrows(
                AccessDeniedException.class,
                () -> service.apply(1L, "second_customer")
        );

        verify(userRepository).findById(1L);
        verifyNoMoreInteractions(userRepository);
        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"EMPLOYEE", "ADMIN", "UNKNOWN"})
    void rejectsApplicantWithoutCustomerRole(String role) {
        when(userRepository.findById(1L))
                .thenReturn(Optional.of(user(1L, "adams", role)));

        assertThrows(
                AccessDeniedException.class,
                () -> service.apply(1L, "second_customer")
        );

        verify(userRepository).findById(1L);
        verifyNoMoreInteractions(userRepository);
        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "\t"})
    void rejectsMissingInvitedUsername(String username) {
        stubApplicant();

        assertThrows(
                BadRequestException.class,
                () -> service.apply(1L, username)
        );

        verify(userRepository).findById(1L);
        verifyNoMoreInteractions(userRepository);
        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void rejectsInvitedUsernameLongerThanFiftyCharacters() {
        stubApplicant();

        assertThrows(
                BadRequestException.class,
                () -> service.apply(1L, "a".repeat(51))
        );

        verify(userRepository).findById(1L);
        verifyNoMoreInteractions(userRepository);
        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void acceptsInvitedUsernameAtMaximumLength() {
        String username = "a".repeat(50);
        stubApplicant();

        when(userRepository.findByUsername(username))
                .thenReturn(Optional.of(user(2L, username, "CUSTOMER")));

        stubAccountSave();

        JointAccountApplicationResponseDTO response =
                service.apply(1L, username);

        assertEquals(Long.valueOf(2L), response.invitedUserId());
        verify(ownerRepository).saveAllAndFlush(anyList());
    }

    @Test
    void rejectsUnknownInvitedUser() {
        stubApplicant();

        when(userRepository.findByUsername("missing"))
                .thenReturn(Optional.empty());

        assertThrows(
                BadRequestException.class,
                () -> service.apply(1L, "missing")
        );

        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"EMPLOYEE", "ADMIN", "UNKNOWN"})
    void rejectsInvitedUserWithoutCustomerRole(String role) {
        stubApplicant();

        when(userRepository.findByUsername("second_customer"))
                .thenReturn(Optional.of(
                        user(2L, "second_customer", role)
                ));

        assertThrows(
                BadRequestException.class,
                () -> service.apply(1L, "second_customer")
        );

        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void rejectsSelfInvitation() {
        BankUserEntity applicant = user(1L, "adams", "CUSTOMER");

        when(userRepository.findById(1L))
                .thenReturn(Optional.of(applicant));

        when(userRepository.findByUsername("adams"))
                .thenReturn(Optional.of(applicant));

        assertThrows(
                BadRequestException.class,
                () -> service.apply(1L, "adams")
        );

        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void propagatesApplicantLookupFailure() {
        DataAccessResourceFailureException failure =
                new DataAccessResourceFailureException("Unavailable");

        when(userRepository.findById(1L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.apply(1L, "second_customer")
                )
        );

        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void propagatesInvitedUserLookupFailure() {
        stubApplicant();

        DataAccessResourceFailureException failure =
                new DataAccessResourceFailureException("Unavailable");

        when(userRepository.findByUsername("second_customer"))
                .thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.apply(1L, "second_customer")
                )
        );

        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void doesNotSaveOwnershipsWhenAccountSaveFails() {
        stubEligibleUsers();

        DataIntegrityViolationException failure =
                new DataIntegrityViolationException("Account insert failed");

        when(accountRepository.save(any(AccountEntity.class)))
                .thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataIntegrityViolationException.class,
                        () -> service.apply(1L, "second_customer")
                )
        );

        verifyNoInteractions(ownerRepository);
    }

    @Test
    void propagatesOwnershipFailureSoTransactionCanRollBack() {
        stubEligibleUsers();
        stubAccountSave();

        DataIntegrityViolationException failure =
                new DataIntegrityViolationException("Ownership insert failed");

        when(ownerRepository.saveAllAndFlush(anyList()))
                .thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataIntegrityViolationException.class,
                        () -> service.apply(1L, "second_customer")
                )
        );

        verify(accountRepository).save(any(AccountEntity.class));
        verify(ownerRepository).saveAllAndFlush(anyList());
    }

    private void stubApplicant() {
        when(userRepository.findById(1L))
                .thenReturn(Optional.of(user(1L, "adams", "CUSTOMER")));
    }

    private void stubEligibleUsers() {
        stubApplicant();

        when(userRepository.findByUsername("second_customer"))
                .thenReturn(Optional.of(
                        user(2L, "second_customer", "CUSTOMER")
                ));
    }

    private void stubAccountSave() {
        when(accountRepository.save(any(AccountEntity.class)))
                .thenAnswer(invocation -> {
                    AccountEntity account = invocation.getArgument(0);
                    account.setAccountId(100L);
                    return account;
                });
    }

    private BankUserEntity user(Long id, String username, String role) {
        BankUserEntity user = new BankUserEntity(
                username,
                "stored-password-hash",
                "Test",
                "Customer",
                username + "@example.com"
        );

        user.setUserId(id);
        user.setRole(role);
        return user;
    }
}
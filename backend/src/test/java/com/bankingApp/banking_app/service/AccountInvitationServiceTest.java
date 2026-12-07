package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountInvitationResponseDTO;
import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerId;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.security.access.AccessDeniedException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AccountInvitationServiceTest {

    private UserRepository userRepository;
    private AccountOwnerRepository ownerRepository;
    private AccountInvitationService service;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        ownerRepository = mock(AccountOwnerRepository.class);

        service = new AccountInvitationService(
                userRepository,
                ownerRepository
        );
    }

    @Test
    void returnsInvitationDetailsForAuthenticatedCustomer() {
        BankUserEntity recipient = user(2L, "recipient", "CUSTOMER");
        BankUserEntity applicant = user(1L, "applicant", "CUSTOMER");

        OffsetDateTime invitedAt =
                OffsetDateTime.parse("2026-12-02T12:00:00Z");

        AccountOwnerEntity invitation =
                invitation(100L, applicant, recipient, invitedAt);

        when(userRepository.findById(2L))
                .thenReturn(Optional.of(recipient));

        when(ownerRepository.findPendingInvitations(2L))
                .thenReturn(List.of(invitation));

        List<AccountInvitationResponseDTO> result =
                service.getPendingInvitations(2L);

        assertEquals(1, result.size());

        AccountInvitationResponseDTO response = result.get(0);

        assertAll(
                () -> assertEquals(Long.valueOf(100L), response.accountId()),
                () -> assertEquals("JOINT", response.accountType()),
                () -> assertEquals("PENDING", response.accountStatus()),
                () -> assertEquals(Long.valueOf(1L), response.applicantId()),
                () -> assertEquals("applicant", response.applicantUsername()),
                () -> assertEquals("INVITED", response.ownershipStatus()),
                () -> assertEquals(invitedAt, response.invitedAt())
        );

        // Query the recipient's invitations, not the applicant's.
        verify(userRepository).findById(2L);
        verify(ownerRepository).findPendingInvitations(2L);

        // Reading invitations must not write to either repository.
        verifyNoMoreInteractions(userRepository, ownerRepository);
    }

    @Test
    void returnsEmptyListWhenCustomerHasNoPendingInvitations() {
        when(userRepository.findById(2L))
                .thenReturn(Optional.of(
                        user(2L, "recipient", "CUSTOMER")
                ));

        when(ownerRepository.findPendingInvitations(2L))
                .thenReturn(List.of());

        List<AccountInvitationResponseDTO> result =
                service.getPendingInvitations(2L);

        assertTrue(result.isEmpty());

        verify(userRepository).findById(2L);
        verify(ownerRepository).findPendingInvitations(2L);
        verifyNoMoreInteractions(userRepository, ownerRepository);
    }

    @Test
    void mapsMultipleInvitationsWithoutDroppingRecords() {
        BankUserEntity recipient = user(2L, "recipient", "CUSTOMER");
        BankUserEntity firstApplicant = user(1L, "first", "CUSTOMER");
        BankUserEntity secondApplicant = user(3L, "second", "CUSTOMER");

        OffsetDateTime firstTime =
                OffsetDateTime.parse("2026-12-02T12:00:00Z");

        when(userRepository.findById(2L))
                .thenReturn(Optional.of(recipient));

        when(ownerRepository.findPendingInvitations(2L))
                .thenReturn(List.of(
                        invitation(
                                100L,
                                firstApplicant,
                                recipient,
                                firstTime
                        ),
                        invitation(
                                101L,
                                secondApplicant,
                                recipient,
                                firstTime.plusHours(1)
                        )
                ));

        List<AccountInvitationResponseDTO> result =
                service.getPendingInvitations(2L);

        assertEquals(
                List.of(100L, 101L),
                result.stream()
                        .map(AccountInvitationResponseDTO::accountId)
                        .toList()
        );

        assertEquals(
                List.of("first", "second"),
                result.stream()
                        .map(AccountInvitationResponseDTO::applicantUsername)
                        .toList()
        );
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(longs = {0L, -1L})
    void rejectsInvalidAuthenticatedId(Long userId) {
        assertThrows(
                AccessDeniedException.class,
                () -> service.getPendingInvitations(userId)
        );

        verifyNoInteractions(userRepository, ownerRepository);
    }

    @Test
    void rejectsUserWhoNoLongerExists() {
        when(userRepository.findById(2L))
                .thenReturn(Optional.empty());

        assertThrows(
                AccessDeniedException.class,
                () -> service.getPendingInvitations(2L)
        );

        verify(userRepository).findById(2L);
        verifyNoInteractions(ownerRepository);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"EMPLOYEE", "ADMIN", "UNKNOWN"})
    void rejectsNonCustomerRoles(String role) {
        when(userRepository.findById(2L))
                .thenReturn(Optional.of(user(2L, "recipient", role)));

        assertThrows(
                AccessDeniedException.class,
                () -> service.getPendingInvitations(2L)
        );

        verifyNoInteractions(ownerRepository);
    }

    @Test
    void propagatesUserLookupFailure() {
        DataAccessResourceFailureException failure =
                new DataAccessResourceFailureException(
                        "Database unavailable"
                );

        when(userRepository.findById(2L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.getPendingInvitations(2L)
                )
        );

        verifyNoInteractions(ownerRepository);
    }

    @Test
    void propagatesInvitationQueryFailure() {
        when(userRepository.findById(2L))
                .thenReturn(Optional.of(
                        user(2L, "recipient", "CUSTOMER")
                ));

        DataAccessResourceFailureException failure =
                new DataAccessResourceFailureException(
                        "Invitation query failed"
                );

        when(ownerRepository.findPendingInvitations(2L))
                .thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.getPendingInvitations(2L)
                )
        );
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

    private AccountOwnerEntity invitation(
            Long accountId,
            BankUserEntity applicant,
            BankUserEntity recipient,
            OffsetDateTime invitedAt
    ) {
        AccountEntity account = new AccountEntity("JOINT", applicant);
        account.setAccountId(accountId);
        account.setStatus("PENDING");
        account.setAppliedAt(invitedAt);

        AccountOwnerEntity ownership = new AccountOwnerEntity(
                account,
                recipient,
                "INVITED",
                invitedAt,
                null
        );

        ownership.setId(new AccountOwnerId(
                accountId,
                recipient.getUserId()
        ));

        return ownership;
    }
}
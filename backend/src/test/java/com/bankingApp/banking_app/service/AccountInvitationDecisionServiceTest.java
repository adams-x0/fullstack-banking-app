package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.InvitationConflictException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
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
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InOrder;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AccountInvitationDecisionServiceTest {

    private UserRepository userRepository;
    private AccountRepository accountRepository;
    private AccountOwnerRepository ownerRepository;
    private AccountInvitationDecisionService service;

    private BankUserEntity customer;
    private AccountEntity account;
    private AccountOwnerEntity ownership;
    private AccountOwnerId ownershipId;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        accountRepository = mock(AccountRepository.class);
        ownerRepository = mock(AccountOwnerRepository.class);

        service = new AccountInvitationDecisionService(
                userRepository,
                accountRepository,
                ownerRepository
        );

        customer = new BankUserEntity();
        customer.setUserId(2L);
        customer.setRole("CUSTOMER");

        account = new AccountEntity();
        account.setAccountId(10L);
        account.setAccountType("JOINT");
        account.setStatus("PENDING");
        account.setBalance(new BigDecimal("0.00"));

        ownershipId = new AccountOwnerId(10L, 2L);

        ownership = new AccountOwnerEntity();
        ownership.setId(ownershipId);
        ownership.setAccount(account);
        ownership.setUser(customer);
        ownership.setOwnershipStatus("INVITED");
        ownership.setInvitedAt(
                OffsetDateTime.now(ZoneOffset.UTC).minusDays(1)
        );

        when(userRepository.findById(2L))
                .thenReturn(Optional.of(customer));

        when(accountRepository.findByIdForUpdate(10L))
                .thenReturn(Optional.of(account));

        when(ownerRepository.findByIdForUpdate(ownershipId))
                .thenReturn(Optional.of(ownership));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void recordsDecisionWithoutApprovingAccount(boolean accept) {
        OffsetDateTime before = OffsetDateTime.now(ZoneOffset.UTC);

        var response = service.respond(2L, 10L, accept);

        OffsetDateTime after = OffsetDateTime.now(ZoneOffset.UTC);
        String expectedStatus = accept ? "ACCEPTED" : "DECLINED";

        assertAll(
                () -> assertEquals(
                        expectedStatus, ownership.getOwnershipStatus()
                ),
                () -> assertNotNull(ownership.getRespondedAt()),
                () -> assertFalse(
                        ownership.getRespondedAt().isBefore(before)
                ),
                () -> assertFalse(
                        ownership.getRespondedAt().isAfter(after)
                ),
                () -> assertEquals(10L, response.accountId()),
                () -> assertEquals(2L, response.userId()),
                () -> assertEquals(
                        expectedStatus, response.ownershipStatus()
                ),
                () -> assertEquals(
                        ownership.getRespondedAt(), response.respondedAt()
                ),
                () -> assertEquals("PENDING", response.accountStatus()),
                () -> assertEquals("PENDING", account.getStatus()),
                () -> assertEquals(
                        new BigDecimal("0.00"), account.getBalance()
                )
        );

        // Check that both decisions acquire locks in the same order.
        InOrder order = inOrder(accountRepository, ownerRepository);
        order.verify(accountRepository).findByIdForUpdate(10L);
        order.verify(ownerRepository).findByIdForUpdate(ownershipId);
        order.verify(ownerRepository).saveAndFlush(ownership);

        verify(accountRepository, never()).save(any(AccountEntity.class));
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(longs = {0, -1})
    void rejectsInvalidAuthenticatedUserId(Long userId) {
        assertThrows(
                AccessDeniedException.class,
                () -> service.respond(userId, 10L, true)
        );

        verifyNoInteractions(
                userRepository, accountRepository, ownerRepository
        );
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(longs = {0, -1})
    void rejectsInvalidAccountId(Long accountId) {
        assertThrows(
                BadRequestException.class,
                () -> service.respond(2L, accountId, true)
        );

        verifyNoInteractions(
                userRepository, accountRepository, ownerRepository
        );
    }

    @Test
    void rejectsMissingAuthenticatedUser() {
        when(userRepository.findById(2L)).thenReturn(Optional.empty());

        assertThrows(
                AccessDeniedException.class,
                () -> service.respond(2L, 10L, true)
        );

        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"EMPLOYEE", "ADMIN", "UNKNOWN"})
    void rejectsNonCustomerRoles(String role) {
        customer.setRole(role);

        assertThrows(
                AccessDeniedException.class,
                () -> service.respond(2L, 10L, true)
        );

        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void rejectsMissingAccount() {
        when(accountRepository.findByIdForUpdate(10L))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.respond(2L, 10L, true)
        );

        verifyNoInteractions(ownerRepository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void rejectsUserWhoHasNoInvitation(boolean accept) {
        when(ownerRepository.findByIdForUpdate(ownershipId))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.respond(2L, 10L, accept)
        );

        // The lookup is restricted to the authenticated user's key.
        verify(ownerRepository).findByIdForUpdate(
                new AccountOwnerId(10L, 2L)
        );
        verifyNoOwnershipWrite();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"INDIVIDUAL", "UNKNOWN"})
    void rejectsNonJointAccounts(String type) {
        account.setAccountType(type);

        assertThrows(
                InvitationConflictException.class,
                () -> service.respond(2L, 10L, true)
        );

        assertInvitationUnchanged();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"APPROVED", "DENIED", "CANCELLED", "UNKNOWN"})
    void rejectsAccountsThatAreNotPending(String status) {
        account.setStatus(status);

        assertThrows(
                InvitationConflictException.class,
                () -> service.respond(2L, 10L, true)
        );

        assertInvitationUnchanged();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"ACCEPTED", "DECLINED", "UNKNOWN"})
    void rejectsOwnershipThatIsNotInvited(String status) {
        OffsetDateTime originalResponse =
                OffsetDateTime.now(ZoneOffset.UTC).minusHours(1);

        ownership.setOwnershipStatus(status);
        ownership.setRespondedAt(originalResponse);

        assertThrows(
                InvitationConflictException.class,
                () -> service.respond(2L, 10L, true)
        );

        assertEquals(status, ownership.getOwnershipStatus());
        assertEquals(originalResponse, ownership.getRespondedAt());
        verifyNoOwnershipWrite();
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void cannotRepeatOrReverseAnAnsweredInvitation(boolean firstDecision) {
        service.respond(2L, 10L, firstDecision);

        OffsetDateTime originalResponse = ownership.getRespondedAt();
        String originalStatus = ownership.getOwnershipStatus();

        assertThrows(
                InvitationConflictException.class,
                () -> service.respond(2L, 10L, firstDecision)
        );

        assertThrows(
                InvitationConflictException.class,
                () -> service.respond(2L, 10L, !firstDecision)
        );

        assertEquals(originalStatus, ownership.getOwnershipStatus());
        assertEquals(originalResponse, ownership.getRespondedAt());
        verify(ownerRepository, times(1)).saveAndFlush(ownership);
    }

    @Test
    void propagatesUserLookupFailure() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(userRepository.findById(2L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.respond(2L, 10L, true)
                )
        );

        verifyNoInteractions(accountRepository, ownerRepository);
    }

    @Test
    void propagatesAccountLookupFailure() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.findByIdForUpdate(10L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.respond(2L, 10L, true)
                )
        );

        verifyNoInteractions(ownerRepository);
    }

    @Test
    void propagatesOwnershipLookupFailure() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(ownerRepository.findByIdForUpdate(ownershipId))
                .thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.respond(2L, 10L, true)
                )
        );

        verifyNoOwnershipWrite();
    }

    @Test
    void doesNotReturnSuccessWhenSavingFails() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(ownerRepository.saveAndFlush(ownership)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.respond(2L, 10L, true)
                )
        );
    }

    private void assertInvitationUnchanged() {
        assertEquals("INVITED", ownership.getOwnershipStatus());
        assertNull(ownership.getRespondedAt());
        verifyNoOwnershipWrite();
    }

    private void verifyNoOwnershipWrite() {
        verify(ownerRepository, never())
                .saveAndFlush(any(AccountOwnerEntity.class));
    }
}
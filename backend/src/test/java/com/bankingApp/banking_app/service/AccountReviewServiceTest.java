package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.exception.UnauthorizedException;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerEntity;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.DataAccessResourceFailureException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class AccountReviewServiceTest {

    private UserRepository userRepository;
    private AccountRepository accountRepository;
    private AccountService service;

    private BankUserEntity reviewer;
    private AccountEntity account;
    private AccountOwnerEntity applicantOwnership;
    private AccountOwnerEntity invitedOwnership;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        accountRepository = mock(AccountRepository.class);

        service = new AccountService(
                userRepository,
                accountRepository
        );

        reviewer = user(99L, "ADMIN");
        BankUserEntity applicant = user(1L, "CUSTOMER");

        account = new AccountEntity("JOINT", applicant);
        account.setAccountId(10L);
        account.setStatus("PENDING");
        account.setBalance(new BigDecimal("0.00"));

        applicantOwnership = ownership(applicant, "ACCEPTED");
        invitedOwnership = ownership(user(2L, "CUSTOMER"), "ACCEPTED");

        account.setOwnerships(new HashSet<>(
                Set.of(applicantOwnership, invitedOwnership)
        ));

        when(userRepository.findById(99L))
                .thenReturn(Optional.of(reviewer));
        when(accountRepository.findByIdForUpdate(10L))
                .thenReturn(Optional.of(account));
        when(accountRepository.save(account))
                .thenReturn(account);
    }

    @ParameterizedTest
    @CsvSource({
            "true, ADMIN, APPROVED",
            "true, EMPLOYEE, APPROVED",
            "false, ADMIN, DENIED",
            "false, EMPLOYEE, DENIED"
    })
    void authorizedReviewerCanReview(
            boolean approve,
            String role,
            String expectedStatus
    ) {
        reviewer.setRole(role);
        OffsetDateTime before = OffsetDateTime.now(ZoneOffset.UTC);

        AccountEntity result = review(approve);

        OffsetDateTime after = OffsetDateTime.now(ZoneOffset.UTC);

        assertAll(
                () -> assertSame(account, result),
                () -> assertEquals(expectedStatus, result.getStatus()),
                () -> assertSame(reviewer, result.getReviewedBy()),
                () -> assertNotNull(result.getReviewedAt()),
                () -> assertFalse(result.getReviewedAt().isBefore(before)),
                () -> assertFalse(result.getReviewedAt().isAfter(after)),
                () -> assertEquals(
                        new BigDecimal("0.00"), result.getBalance()
                ),
                () -> assertEquals(
                        "ACCEPTED", applicantOwnership.getOwnershipStatus()
                ),
                () -> assertEquals(
                        "ACCEPTED", invitedOwnership.getOwnershipStatus()
                )
        );

        // Both operations must load with a lock before saving.
        var order = inOrder(accountRepository);
        order.verify(accountRepository).findByIdForUpdate(10L);
        order.verify(accountRepository).save(account);

        verify(accountRepository, never()).findByAccountId(any());
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void individualAccountCanBeReviewed(boolean approve) {
        account.setAccountType("INDIVIDUAL");
        account.getOwnerships().remove(invitedOwnership);

        review(approve);

        assertEquals(
                approve ? "APPROVED" : "DENIED",
                account.getStatus()
        );
        verify(accountRepository).save(account);
    }

    @ParameterizedTest
    @ValueSource(strings = {"INVITED", "DECLINED"})
    void denialDoesNotRequireInvitationAcceptance(String status) {
        invitedOwnership.setOwnershipStatus(status);

        OffsetDateTime respondedAt = "DECLINED".equals(status)
                ? OffsetDateTime.now(ZoneOffset.UTC).minusHours(1)
                : null;
        invitedOwnership.setRespondedAt(respondedAt);

        service.denyAccount(10L, 99L);

        assertEquals("DENIED", account.getStatus());
        assertEquals(status, invitedOwnership.getOwnershipStatus());
        assertEquals(respondedAt, invitedOwnership.getRespondedAt());
        assertEquals("ACCEPTED", applicantOwnership.getOwnershipStatus());
        verify(accountRepository).save(account);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"INVITED", "DECLINED", "UNKNOWN"})
    void approvalRequiresEveryOwnerToAccept(String status) {
        invitedOwnership.setOwnershipStatus(status);

        assertThrows(
                BadRequestException.class,
                () -> service.approveAccount(10L, 99L)
        );

        assertReviewUnchanged();
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 1})
    void approvalRequiresAtLeastTwoOwners(int count) {
        account.getOwnerships().clear();

        if (count == 1) {
            account.getOwnerships().add(applicantOwnership);
        }

        assertThrows(
                BadRequestException.class,
                () -> service.approveAccount(10L, 99L)
        );

        assertReviewUnchanged();
    }

    @Test
    void approvalRejectsNullOwnershipCollection() {
        account.setOwnerships(null);

        assertThrows(
                BadRequestException.class,
                () -> service.approveAccount(10L, 99L)
        );

        assertReviewUnchanged();
    }

    @Test
    void approvalRequiresDistinctOwners() {
        invitedOwnership.setUser(applicantOwnership.getUser());

        assertThrows(
                BadRequestException.class,
                () -> service.approveAccount(10L, 99L)
        );

        assertReviewUnchanged();
    }

    @Test
    void approvalRequiresApplicantAmongOwners() {
        account.setAppliedBy(user(3L, "CUSTOMER"));

        assertThrows(
                BadRequestException.class,
                () -> service.approveAccount(10L, 99L)
        );

        assertReviewUnchanged();
    }

    @Test
    void approvalRejectsMissingApplicant() {
        account.setAppliedBy(null);

        assertThrows(
                BadRequestException.class,
                () -> service.approveAccount(10L, 99L)
        );

        assertReviewUnchanged();
    }

    @ParameterizedTest
    @ValueSource(strings = {"NULL_RECORD", "NULL_USER", "NULL_USER_ID"})
    void approvalRejectsInvalidOwnershipRecord(String scenario) {
        switch (scenario) {
            case "NULL_RECORD" -> account.getOwnerships().add(null);
            case "NULL_USER" -> invitedOwnership.setUser(null);
            case "NULL_USER_ID" ->
                    invitedOwnership.getUser().setUserId(null);
        }

        assertThrows(
                BadRequestException.class,
                () -> service.approveAccount(10L, 99L)
        );

        assertReviewUnchanged();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"UNKNOWN"})
    void approvalRejectsUnsupportedAccountType(String type) {
        account.setAccountType(type);

        assertThrows(
                BadRequestException.class,
                () -> service.approveAccount(10L, 99L)
        );

        assertReviewUnchanged();
    }

    @ParameterizedTest
    @CsvSource({
            "true, CUSTOMER",
            "true, UNKNOWN",
            "false, CUSTOMER",
            "false, UNKNOWN"
    })
    void rejectsUnauthorizedReviewer(boolean approve, String role) {
        reviewer.setRole(role);

        assertThrows(
                UnauthorizedException.class,
                () -> review(approve)
        );

        verifyNoInteractions(accountRepository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void rejectsReviewerWithoutRole(boolean approve) {
        reviewer.setRole(null);

        assertThrows(
                UnauthorizedException.class,
                () -> review(approve)
        );

        verifyNoInteractions(accountRepository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void rejectsMissingReviewer(boolean approve) {
        when(userRepository.findById(99L)).thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> review(approve)
        );

        verifyNoInteractions(accountRepository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void rejectsMissingAccount(boolean approve) {
        when(accountRepository.findByIdForUpdate(10L))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> review(approve)
        );

        verify(accountRepository, never()).save(any(AccountEntity.class));
    }

    @ParameterizedTest
    @CsvSource({
            "true, APPROVED",
            "true, DENIED",
            "true, CANCELLED",
            "true, UNKNOWN",
            "false, APPROVED",
            "false, DENIED",
            "false, CANCELLED",
            "false, UNKNOWN"
    })
    void rejectsNonPendingAccounts(boolean approve, String status) {
        account.setStatus(status);

        assertThrows(
                BadRequestException.class,
                () -> review(approve)
        );

        assertEquals(status, account.getStatus());
        assertNull(account.getReviewedBy());
        assertNull(account.getReviewedAt());
        verify(accountRepository, never()).save(any(AccountEntity.class));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void rejectsNullAccountStatus(boolean approve) {
        account.setStatus(null);

        assertThrows(
                BadRequestException.class,
                () -> review(approve)
        );

        assertNull(account.getStatus());
        verify(accountRepository, never()).save(any(AccountEntity.class));
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void cannotRepeatOrReverseCompletedReview(boolean firstApproval) {
        review(firstApproval);

        String originalStatus = account.getStatus();
        OffsetDateTime originalTime = account.getReviewedAt();

        assertThrows(
                BadRequestException.class,
                () -> review(firstApproval)
        );
        assertThrows(
                BadRequestException.class,
                () -> review(!firstApproval)
        );

        assertEquals(originalStatus, account.getStatus());
        assertEquals(originalTime, account.getReviewedAt());
        assertSame(reviewer, account.getReviewedBy());
        verify(accountRepository, times(1)).save(account);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void propagatesReviewerLookupFailure(boolean approve) {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(userRepository.findById(99L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> review(approve)
                )
        );

        verifyNoInteractions(accountRepository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void propagatesAccountLockFailure(boolean approve) {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.findByIdForUpdate(10L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> review(approve)
                )
        );

        assertReviewUnchanged();
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void propagatesSaveFailure(boolean approve) {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.save(account)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> review(approve)
                )
        );
    }

    // Test helper: exercise either real service method.
    private AccountEntity review(boolean approve) {
        return approve
                ? service.approveAccount(10L, 99L)
                : service.denyAccount(10L, 99L);
    }

    private void assertReviewUnchanged() {
        assertEquals("PENDING", account.getStatus());
        assertNull(account.getReviewedBy());
        assertNull(account.getReviewedAt());
        verify(accountRepository, never()).save(any(AccountEntity.class));
    }

    private BankUserEntity user(Long id, String role) {
        BankUserEntity user = new BankUserEntity();
        user.setUserId(id);
        user.setRole(role);
        return user;
    }

    private AccountOwnerEntity ownership(
            BankUserEntity user,
            String status
    ) {
        AccountOwnerEntity ownership = new AccountOwnerEntity();
        ownership.setAccount(account);
        ownership.setUser(user);
        ownership.setOwnershipStatus(status);
        return ownership;
    }
}
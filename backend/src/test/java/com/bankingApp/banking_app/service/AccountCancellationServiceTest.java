package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.exception.UnauthorizedException;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.dao.DataAccessResourceFailureException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AccountCancellationServiceTest {

    private UserRepository userRepository;
    private AccountRepository accountRepository;
    private AccountService service;

    private BankUserEntity admin;
    private BankUserEntity originalReviewer;
    private AccountEntity account;
    private OffsetDateTime originalReviewTime;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        accountRepository = mock(AccountRepository.class);

        service = new AccountService(
                userRepository,
                accountRepository
        );

        admin = new BankUserEntity();
        admin.setUserId(99L);
        admin.setRole("ADMIN");

        originalReviewer = new BankUserEntity();
        originalReviewer.setUserId(88L);
        originalReviewer.setRole("EMPLOYEE");

        originalReviewTime =
                OffsetDateTime.now(ZoneOffset.UTC).minusDays(1);

        account = new AccountEntity();
        account.setAccountId(10L);
        account.setStatus("APPROVED");
        account.setBalance(new BigDecimal("0.00"));
        account.setReviewedBy(originalReviewer);
        account.setReviewedAt(originalReviewTime);

        when(userRepository.findById(99L))
                .thenReturn(Optional.of(admin));
        when(accountRepository.findByIdForUpdate(10L))
                .thenReturn(Optional.of(account));
        when(accountRepository.save(account))
                .thenReturn(account);
    }

    @ParameterizedTest
    @ValueSource(strings = {"PENDING", "APPROVED"})
    void cancelsAccountAndPreservesReviewHistory(String status) {
        account.setStatus(status);

        if ("PENDING".equals(status)) {
            account.setReviewedBy(null);
            account.setReviewedAt(null);
        }

        BankUserEntity expectedReviewer = account.getReviewedBy();
        OffsetDateTime expectedReviewTime = account.getReviewedAt();

        OffsetDateTime before = OffsetDateTime.now(ZoneOffset.UTC);

        AccountEntity result = service.cancelAccount(10L, 99L);

        OffsetDateTime after = OffsetDateTime.now(ZoneOffset.UTC);

        assertAll(
                () -> assertSame(account, result),
                () -> assertEquals("CANCELLED", result.getStatus()),
                () -> assertSame(admin, result.getCancelledBy()),
                () -> assertNotNull(result.getCancelledAt()),
                () -> assertFalse(result.getCancelledAt().isBefore(before)),
                () -> assertFalse(result.getCancelledAt().isAfter(after)),
                () -> assertSame(
                        expectedReviewer, result.getReviewedBy()
                ),
                () -> assertEquals(
                        expectedReviewTime, result.getReviewedAt()
                ),
                () -> assertEquals(
                        new BigDecimal("0.00"), result.getBalance()
                )
        );

        var order = inOrder(accountRepository);
        order.verify(accountRepository).findByIdForUpdate(10L);
        order.verify(accountRepository).save(account);

    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"CUSTOMER", "EMPLOYEE", "UNKNOWN"})
    void rejectsNonAdmin(String role) {
        admin.setRole(role);

        assertThrows(
                UnauthorizedException.class,
                () -> service.cancelAccount(10L, 99L)
        );

        verifyNoInteractions(accountRepository);
    }

    @Test
    void rejectsMissingAdmin() {
        when(userRepository.findById(99L)).thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.cancelAccount(10L, 99L)
        );

        verifyNoInteractions(accountRepository);
    }

    @Test
    void rejectsMissingAccount() {
        when(accountRepository.findByIdForUpdate(10L))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.cancelAccount(10L, 99L)
        );

        verifyNoSave();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"DENIED", "CANCELLED", "UNKNOWN"})
    void rejectsUnsupportedAccountStatus(String status) {
        account.setStatus(status);

        assertThrows(
                BadRequestException.class,
                () -> service.cancelAccount(10L, 99L)
        );

        assertEquals(status, account.getStatus());
        assertReviewPreserved();
        assertNull(account.getCancelledBy());
        assertNull(account.getCancelledAt());
        verifyNoSave();
    }

    @ParameterizedTest
    @ValueSource(strings = {"0.01", "100.00", "-0.01"})
    void rejectsAnyNonZeroBalance(String balance) {
        account.setBalance(new BigDecimal(balance));

        assertThrows(
                BadRequestException.class,
                () -> service.cancelAccount(10L, 99L)
        );

        assertEquals("APPROVED", account.getStatus());
        assertEquals(new BigDecimal(balance), account.getBalance());
        assertReviewPreserved();
        assertNull(account.getCancelledBy());
        assertNull(account.getCancelledAt());
        verifyNoSave();
    }

    @Test
    void repeatedCancellationDoesNotOverwriteCancellationDetails() {
        service.cancelAccount(10L, 99L);

        OffsetDateTime cancellationTime = account.getCancelledAt();

        assertThrows(
                BadRequestException.class,
                () -> service.cancelAccount(10L, 99L)
        );

        assertEquals("CANCELLED", account.getStatus());
        assertSame(admin, account.getCancelledBy());
        assertEquals(cancellationTime, account.getCancelledAt());
        assertReviewPreserved();
        verify(accountRepository, times(1)).save(account);
    }

    @Test
    void propagatesAdminLookupFailure() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(userRepository.findById(99L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.cancelAccount(10L, 99L)
                )
        );

        verifyNoInteractions(accountRepository);
    }

    @Test
    void propagatesAccountLockFailure() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.findByIdForUpdate(10L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.cancelAccount(10L, 99L)
                )
        );

        assertEquals("APPROVED", account.getStatus());
        assertReviewPreserved();
        verifyNoSave();
    }

    @Test
    void doesNotReturnSuccessWhenSavingFails() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.save(account)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.cancelAccount(10L, 99L)
                )
        );

        // This checks error propagation.
        // Mockito does not perform database transaction rollback.
    }

    private void assertReviewPreserved() {
        assertSame(originalReviewer, account.getReviewedBy());
        assertEquals(originalReviewTime, account.getReviewedAt());
    }

    private void verifyNoSave() {
        verify(accountRepository, never()).save(any(AccountEntity.class));
    }
}
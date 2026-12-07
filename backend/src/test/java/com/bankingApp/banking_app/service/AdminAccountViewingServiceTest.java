package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AdminAccountViewingServiceTest {

    private UserRepository userRepository;
    private AccountRepository accountRepository;
    private AdminAccountViewingService service;

    private BankUserEntity admin;
    private AccountEntity account;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        accountRepository = mock(AccountRepository.class);

        service = new AdminAccountViewingService(
                userRepository, accountRepository
        );

        admin = new BankUserEntity();
        admin.setUserId(99L);
        admin.setRole("ADMIN");

        BankUserEntity applicant = new BankUserEntity();
        applicant.setUserId(1L);

        account = new AccountEntity("INDIVIDUAL", applicant);
        account.setAccountId(10L);
        account.setStatus("PENDING");
        account.setBalance(new BigDecimal("0.00"));
        account.setAppliedAt(
                OffsetDateTime.parse("2026-12-01T12:00:00Z")
        );

        when(userRepository.findById(99L))
                .thenReturn(Optional.of(admin));
        when(accountRepository.findAllForAdminView())
                .thenReturn(List.of(account));
        when(accountRepository.findForAdminViewById(10L))
                .thenReturn(Optional.of(account));
    }

    @Test
    void listsAccountsWithoutRequiringOwnership() {
        assertTrue(account.getOwnerships().isEmpty());

        var result = service.getAllAccounts(99L);

        assertEquals(1, result.size());
        assertEquals(Long.valueOf(10L), result.get(0).getAccountId());
        assertEquals(Long.valueOf(1L), result.get(0).getAppliedBy());
        assertNull(result.get(0).getReviewedBy());
        assertNull(result.get(0).getReviewedAt());

        verify(accountRepository).findAllForAdminView();
        verifyNoMoreInteractions(accountRepository);
    }

    @Test
    void returnsEmptyListWhenNoAccountsExist() {
        when(accountRepository.findAllForAdminView())
                .thenReturn(List.of());

        assertTrue(service.getAllAccounts(99L).isEmpty());
    }

    @Test
    void returnsAllAccountsInRepositoryOrder() {
        AccountEntity second = new AccountEntity(
                "JOINT", account.getAppliedBy()
        );
        second.setAccountId(20L);

        when(accountRepository.findAllForAdminView())
                .thenReturn(List.of(account, second));

        var result = service.getAllAccounts(99L);

        assertEquals(2, result.size());
        assertEquals(Long.valueOf(10L), result.get(0).getAccountId());
        assertEquals(Long.valueOf(20L), result.get(1).getAccountId());
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "PENDING", "APPROVED", "DENIED", "CANCELLED"
    })
    void doesNotFilterByAccountStatus(String status) {
        account.setStatus(status);

        assertEquals(
                status,
                service.getAccount(99L, 10L).getStatus()
        );
        assertEquals(
                status,
                service.getAllAccounts(99L).get(0).getStatus()
        );
    }

    @Test
    void mapsBalanceAndReviewInformation() {
        account.setStatus("APPROVED");
        account.setBalance(new BigDecimal("125.50"));
        account.setReviewedBy(admin);

        OffsetDateTime reviewedAt =
                OffsetDateTime.parse("2026-12-02T12:00:00Z");
        account.setReviewedAt(reviewedAt);

        var result = service.getAccount(99L, 10L);

        assertEquals(Long.valueOf(10L), result.getAccountId());
        assertEquals("INDIVIDUAL", result.getAccountType());
        assertEquals(new BigDecimal("125.50"), result.getBalance());
        assertEquals(account.getAppliedAt(), result.getAppliedAt());
        assertEquals(Long.valueOf(1L), result.getAppliedBy());
        assertEquals(Long.valueOf(99L), result.getReviewedBy());
        assertEquals(reviewedAt, result.getReviewedAt());

        verify(accountRepository).findForAdminViewById(10L);
        verifyNoMoreInteractions(accountRepository);
    }

    @Test
    void rejectsMissingAccount() {
        when(accountRepository.findForAdminViewById(10L))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.getAccount(99L, 10L)
        );
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(longs = {0L, -1L})
    void rejectsInvalidAccountId(Long accountId) {
        assertThrows(
                BadRequestException.class,
                () -> service.getAccount(99L, accountId)
        );

        verifyNoInteractions(accountRepository);
    }

    static Stream<Arguments> invalidUserIds() {
        return Stream.of(true, false).flatMap(list ->
                Stream.of(null, 0L, -1L)
                        .map(id -> Arguments.of(list, id))
        );
    }

    @ParameterizedTest
    @MethodSource("invalidUserIds")
    void rejectsInvalidAuthenticatedId(boolean list, Long userId) {
        assertThrows(
                AccessDeniedException.class,
                () -> invoke(list, userId)
        );

        verifyNoInteractions(userRepository, accountRepository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void rejectsMissingUser(boolean list) {
        when(userRepository.findById(99L)).thenReturn(Optional.empty());

        assertThrows(
                AccessDeniedException.class,
                () -> invoke(list, 99L)
        );

        verifyNoInteractions(accountRepository);
    }

    static Stream<Arguments> invalidRoles() {
        return Stream.of(true, false).flatMap(list ->
                Stream.of(null, "CUSTOMER", "EMPLOYEE", "UNKNOWN")
                        .map(role -> Arguments.of(list, role))
        );
    }

    @ParameterizedTest
    @MethodSource("invalidRoles")
    void rejectsNonAdminRoles(boolean list, String role) {
        admin.setRole(role);

        assertThrows(
                AccessDeniedException.class,
                () -> invoke(list, 99L)
        );

        verifyNoInteractions(accountRepository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void propagatesUserLookupFailure(boolean list) {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(userRepository.findById(99L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> invoke(list, 99L)
                )
        );

        verifyNoInteractions(accountRepository);
    }

    @Test
    void propagatesListQueryFailure() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.findAllForAdminView()).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.getAllAccounts(99L)
                )
        );
    }

    @Test
    void propagatesSingleAccountQueryFailure() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.findForAdminViewById(10L))
                .thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.getAccount(99L, 10L)
                )
        );
    }

    private void invoke(boolean list, Long userId) {
        if (list) {
            service.getAllAccounts(userId);
        } else {
            service.getAccount(userId, 10L);
        }
    }
}
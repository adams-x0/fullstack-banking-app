package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerId;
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

class CustomerAccountServiceTest {

    private UserRepository userRepository;
    private AccountOwnerRepository ownerRepository;
    private CustomerAccountService service;

    private BankUserEntity customer;
    private AccountEntity account;
    private AccountOwnerEntity ownership;
    private AccountOwnerId ownershipId;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        ownerRepository = mock(AccountOwnerRepository.class);

        service = new CustomerAccountService(
                userRepository,
                ownerRepository
        );

        customer = new BankUserEntity();
        customer.setUserId(2L);
        customer.setRole("CUSTOMER");

        // The logged-in customer is a joint owner, not the applicant.
        BankUserEntity applicant = new BankUserEntity();
        applicant.setUserId(1L);

        account = new AccountEntity("JOINT", applicant);
        account.setAccountId(10L);
        account.setStatus("PENDING");
        account.setBalance(new BigDecimal("0.00"));
        account.setAppliedAt(
                OffsetDateTime.parse("2026-12-01T12:00:00Z")
        );

        ownershipId = new AccountOwnerId(10L, 2L);
        ownership = new AccountOwnerEntity();
        ownership.setId(ownershipId);
        ownership.setUser(customer);
        ownership.setAccount(account);
        ownership.setOwnershipStatus("ACCEPTED");

        when(userRepository.findById(2L))
                .thenReturn(Optional.of(customer));
        when(ownerRepository.findAccountsByAcceptedOwner(2L))
                .thenReturn(List.of(account));
        when(ownerRepository.findById(ownershipId))
                .thenReturn(Optional.of(ownership));
    }

    @Test
    void listsAccountsUsingAuthenticatedCustomerId() {
        List<AccountResponseDTO> response = service.getMyAccounts(2L);

        assertEquals(1, response.size());
        assertAccountFields(response.get(0));

        verify(ownerRepository).findAccountsByAcceptedOwner(2L);
        verifyNoMoreInteractions(ownerRepository);
    }

    @Test
    void returnsEmptyListWhenCustomerHasNoAcceptedAccounts() {
        when(ownerRepository.findAccountsByAcceptedOwner(2L))
                .thenReturn(List.of());

        assertTrue(service.getMyAccounts(2L).isEmpty());
    }

    @Test
    void mapsEveryAccountInRepositoryOrder() {
        AccountEntity second = new AccountEntity(
                "INDIVIDUAL", customer
        );
        second.setAccountId(20L);

        when(ownerRepository.findAccountsByAcceptedOwner(2L))
                .thenReturn(List.of(account, second));

        List<AccountResponseDTO> response = service.getMyAccounts(2L);

        assertEquals(
                List.of(10L, 20L),
                response.stream().map(AccountResponseDTO::getAccountId).toList()
        );
    }

    @Test
    void acceptedJointOwnerCanViewAccountTheyDidNotApplyFor() {
        AccountResponseDTO response = service.getMyAccount(2L, 10L);

        assertAccountFields(response);

        verify(ownerRepository).findById(new AccountOwnerId(10L, 2L));
        verifyNoMoreInteractions(ownerRepository);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "PENDING", "APPROVED", "DENIED", "CANCELLED"
    })
    void accountStatusDoesNotHideAcceptedOwnership(String status) {
        account.setStatus(status);

        assertEquals(
                status,
                service.getMyAccount(2L, 10L).getStatus()
        );
        assertEquals(
                status,
                service.getMyAccounts(2L).get(0).getStatus()
        );
    }

    @Test
    void returnsBalanceAndReviewerDetails() {
        BankUserEntity reviewer = new BankUserEntity();
        reviewer.setUserId(99L);

        OffsetDateTime reviewedAt =
                OffsetDateTime.parse("2026-12-02T12:00:00Z");

        account.setStatus("APPROVED");
        account.setBalance(new BigDecimal("125.50"));
        account.setReviewedBy(reviewer);
        account.setReviewedAt(reviewedAt);

        AccountResponseDTO response = service.getMyAccount(2L, 10L);

        assertEquals(new BigDecimal("125.50"), response.getBalance());
        assertEquals(Long.valueOf(99L), response.getReviewedBy());
        assertEquals(reviewedAt, response.getReviewedAt());
    }

    @Test
    void returnsNotFoundWhenCustomerHasNoOwnership() {
        when(ownerRepository.findById(ownershipId))
                .thenReturn(Optional.empty());

        ResourceNotFoundException exception = assertThrows(
                ResourceNotFoundException.class,
                () -> service.getMyAccount(2L, 10L)
        );

        assertEquals("Account not found.", exception.getMessage());
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"INVITED", "DECLINED", "UNKNOWN"})
    void rejectsOwnershipThatWasNotAccepted(String status) {
        ownership.setOwnershipStatus(status);

        ResourceNotFoundException exception = assertThrows(
                ResourceNotFoundException.class,
                () -> service.getMyAccount(2L, 10L)
        );

        assertEquals("Account not found.", exception.getMessage());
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

        verifyNoInteractions(userRepository, ownerRepository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void rejectsMissingCustomer(boolean list) {
        when(userRepository.findById(2L)).thenReturn(Optional.empty());

        assertThrows(
                AccessDeniedException.class,
                () -> invoke(list, 2L)
        );

        verifyNoInteractions(ownerRepository);
    }

    static Stream<Arguments> nonCustomerRoles() {
        return Stream.of(true, false).flatMap(list ->
                Stream.of(null, "ADMIN", "EMPLOYEE", "UNKNOWN")
                        .map(role -> Arguments.of(list, role))
        );
    }

    @ParameterizedTest
    @MethodSource("nonCustomerRoles")
    void rejectsNonCustomerRoles(boolean list, String role) {
        customer.setRole(role);

        assertThrows(
                AccessDeniedException.class,
                () -> invoke(list, 2L)
        );

        verifyNoInteractions(ownerRepository);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(longs = {0L, -1L})
    void rejectsInvalidAccountId(Long accountId) {
        assertThrows(
                BadRequestException.class,
                () -> service.getMyAccount(2L, accountId)
        );

        verifyNoInteractions(ownerRepository);
    }

    @ParameterizedTest
    @ValueSource(booleans = {true, false})
    void propagatesUserLookupFailure(boolean list) {
        var failure =
                new DataAccessResourceFailureException("Unavailable");

        when(userRepository.findById(2L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> invoke(list, 2L)
                )
        );

        verifyNoInteractions(ownerRepository);
    }

    @Test
    void propagatesAccountListFailure() {
        var failure =
                new DataAccessResourceFailureException("Unavailable");

        when(ownerRepository.findAccountsByAcceptedOwner(2L))
                .thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.getMyAccounts(2L)
                )
        );
    }

    @Test
    void propagatesOwnershipLookupFailure() {
        var failure =
                new DataAccessResourceFailureException("Unavailable");

        when(ownerRepository.findById(ownershipId)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.getMyAccount(2L, 10L)
                )
        );
    }

    // Exercise both viewing methods with the same authorization cases.
    private void invoke(boolean list, Long userId) {
        if (list) {
            service.getMyAccounts(userId);
        } else {
            service.getMyAccount(userId, 10L);
        }
    }

    private void assertAccountFields(AccountResponseDTO response) {
        assertAll(
                () -> assertEquals(
                        Long.valueOf(10L), response.getAccountId()
                ),
                () -> assertEquals("JOINT", response.getAccountType()),
                () -> assertEquals("PENDING", response.getStatus()),
                () -> assertEquals(
                        new BigDecimal("0.00"), response.getBalance()
                ),
                () -> assertEquals(
                        account.getAppliedAt(), response.getAppliedAt()
                ),
                () -> assertEquals(
                        Long.valueOf(1L), response.getAppliedBy()
                ),
                () -> assertNull(response.getReviewedBy()),
                () -> assertNull(response.getReviewedAt())
        );
    }
}
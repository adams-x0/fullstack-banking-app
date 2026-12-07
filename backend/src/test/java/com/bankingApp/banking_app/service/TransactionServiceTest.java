package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.repository.*;
import com.bankingApp.banking_app.repository.entity.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class TransactionServiceTest {

    enum Operation {
        DEPOSIT, WITHDRAWAL, TRANSFER
    }

    private UserRepository userRepository;
    private AccountRepository accountRepository;
    private AccountOwnerRepository ownerRepository;
    private TransactionRepository transactionRepository;
    private TransactionService service;

    private BankUserEntity actor;
    private AccountEntity source;
    private AccountEntity destination;
    private AccountOwnerEntity ownership;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        accountRepository = mock(AccountRepository.class);
        ownerRepository = mock(AccountOwnerRepository.class);
        transactionRepository = mock(TransactionRepository.class);

        service = new TransactionService(
                userRepository,
                accountRepository,
                ownerRepository,
                transactionRepository
        );

        actor = user(2L, "CUSTOMER");

        // The caller is an accepted joint owner, not the applicant.
        source = account(10L, "100.00", user(1L, "CUSTOMER"));
        source.setAccountType("JOINT");

        // Recipient belongs to somebody else.
        destination = account(20L, "50.00", user(3L, "CUSTOMER"));

        ownership = new AccountOwnerEntity();
        ownership.setAccount(source);
        ownership.setUser(actor);
        ownership.setOwnershipStatus("ACCEPTED");

        when(userRepository.findById(2L))
                .thenReturn(Optional.of(actor));
        when(accountRepository.findByIdForUpdate(10L))
                .thenReturn(Optional.of(source));
        when(accountRepository.findByIdForUpdate(20L))
                .thenReturn(Optional.of(destination));
        when(ownerRepository.findById(new AccountOwnerId(10L, 2L)))
                .thenReturn(Optional.of(ownership));
        when(ownerRepository.existsByIdAndOwnershipStatus(
                new AccountOwnerId(10L, 2L),
                "ACCEPTED"
        )).thenReturn(true);
    }

    @ParameterizedTest
    @CsvSource({
            "DEPOSIT, CUSTOMER, 125.00, 50.00",
            "WITHDRAWAL, CUSTOMER, 75.00, 50.00",
            "TRANSFER, CUSTOMER, 75.00, 75.00",
            "DEPOSIT, ADMIN, 125.00, 50.00",
            "WITHDRAWAL, ADMIN, 75.00, 50.00",
            "TRANSFER, ADMIN, 75.00, 75.00"
    })
    void updatesBalancesAndRecordsTransaction(
            Operation operation,
            String role,
            String sourceBalance,
            String destinationBalance
    ) {
        actor.setRole(role);

        AccountResponseDTO response = perform(
                operation, new BigDecimal("25.00")
        );

        assertEquals(new BigDecimal(sourceBalance), source.getBalance());
        assertEquals(
                new BigDecimal(destinationBalance),
                destination.getBalance()
        );
        assertEquals(Long.valueOf(10L), response.getAccountId());
        assertEquals(source.getBalance(), response.getBalance());
        assertEquals("APPROVED", response.getStatus());

        ArgumentCaptor<BankTransactionEntity> captor =
                ArgumentCaptor.forClass(BankTransactionEntity.class);

        verify(transactionRepository).saveAndFlush(captor.capture());
        BankTransactionEntity saved = captor.getValue();

        assertEquals(operation.name(), saved.getTransactionType());
        assertEquals(new BigDecimal("25.00"), saved.getAmount());
        assertSame(actor, saved.getPerformedBy());

        switch (operation) {
            case DEPOSIT -> {
                assertNull(saved.getSourceAccount());
                assertSame(source, saved.getDestinationAccount());
            }
            case WITHDRAWAL -> {
                assertSame(source, saved.getSourceAccount());
                assertNull(saved.getDestinationAccount());
            }
            case TRANSFER -> {
                assertSame(source, saved.getSourceAccount());
                assertSame(destination, saved.getDestinationAccount());

                // Transfer conserves the total balance.
                assertEquals(
                        new BigDecimal("150.00"),
                        source.getBalance().add(destination.getBalance())
                );
            }
        }

        verify(accountRepository).save(source);

        if (operation == Operation.TRANSFER) {
            verify(accountRepository).save(destination);
        } else {
            verify(accountRepository, never()).save(destination);
        }

        if ("ADMIN".equals(role)) {
            verifyNoInteractions(ownerRepository);
        } else {
            verify(ownerRepository).findById(
                    new AccountOwnerId(10L, 2L)
            );

            // Receiving money does not require ownership of the destination.
            verify(ownerRepository, never()).findById(
                    new AccountOwnerId(20L, 2L)
            );
        }

        var order = inOrder(accountRepository, transactionRepository);
        order.verify(accountRepository).findByIdForUpdate(10L);

        if (operation == Operation.TRANSFER) {
            order.verify(accountRepository).findByIdForUpdate(20L);
        }

        order.verify(accountRepository).save(source);

        if (operation == Operation.TRANSFER) {
            order.verify(accountRepository).save(destination);
        }

        order.verify(transactionRepository)
                .saveAndFlush(any(BankTransactionEntity.class));
    }

    static Stream<Arguments> invalidAmounts() {
        return Stream.of(Operation.values()).flatMap(operation ->
                Stream.of(
                        null, "0", "-1", "0.001", "12.345",
                        "10000000000000.00"
                ).map(value -> Arguments.of(operation, value))
        );
    }

    @ParameterizedTest
    @MethodSource("invalidAmounts")
    void rejectsInvalidAmounts(Operation operation, String value) {
        BigDecimal amount = value == null ? null : new BigDecimal(value);

        assertThrows(
                BadRequestException.class,
                () -> perform(operation, amount)
        );

        assertNoChanges();
        verify(accountRepository, never()).findByIdForUpdate(any());
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void acceptsTrailingZerosAndStoresTwoDecimalPlaces(Operation operation) {
        perform(operation, new BigDecimal("10.500"));

        ArgumentCaptor<BankTransactionEntity> captor =
                ArgumentCaptor.forClass(BankTransactionEntity.class);
        verify(transactionRepository).saveAndFlush(captor.capture());

        assertEquals(new BigDecimal("10.50"), captor.getValue().getAmount());
    }

    static Stream<Arguments> invalidActorIds() {
        return Stream.of(Operation.values()).flatMap(operation ->
                Stream.of(null, 0L, -1L)
                        .map(id -> Arguments.of(operation, id))
        );
    }

    @ParameterizedTest
    @MethodSource("invalidActorIds")
    void rejectsInvalidActorId(Operation operation, Long userId) {
        assertThrows(
                AccessDeniedException.class,
                () -> perform(operation, BigDecimal.ONE, 10L, 20L, userId)
        );

        verifyNoInteractions(
                userRepository, accountRepository,
                ownerRepository, transactionRepository
        );
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void rejectsMissingActor(Operation operation) {
        when(userRepository.findById(2L)).thenReturn(Optional.empty());

        assertThrows(
                AccessDeniedException.class,
                () -> perform(operation, BigDecimal.ONE)
        );

        assertNoChanges();
    }

    static Stream<Arguments> invalidRoles() {
        return Stream.of(Operation.values()).flatMap(operation ->
                Stream.of(null, "EMPLOYEE", "UNKNOWN")
                        .map(role -> Arguments.of(operation, role))
        );
    }

    @ParameterizedTest
    @MethodSource("invalidRoles")
    void rejectsUnauthorizedRole(Operation operation, String role) {
        actor.setRole(role);

        assertThrows(
                AccessDeniedException.class,
                () -> perform(operation, BigDecimal.ONE)
        );

        assertNoChanges();
        verify(accountRepository, never()).findByIdForUpdate(any());
    }

    static Stream<Arguments> invalidAccountIds() {
        return Stream.of(Operation.values()).flatMap(operation ->
                Stream.of(null, 0L, -1L)
                        .map(id -> Arguments.of(operation, id))
        );
    }

    @ParameterizedTest
    @MethodSource("invalidAccountIds")
    void rejectsInvalidAccountId(Operation operation, Long accountId) {
        assertThrows(
                BadRequestException.class,
                () -> perform(operation, BigDecimal.ONE, accountId, 20L, 2L)
        );

        assertNoChanges();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(longs = {0L, -1L})
    void rejectsInvalidTransferDestination(Long destinationId) {
        assertThrows(
                BadRequestException.class,
                () -> service.transfer(10L, destinationId, 2L, BigDecimal.ONE)
        );

        assertNoChanges();
    }

    @Test
    void rejectsTransferToSameAccount() {
        assertThrows(
                BadRequestException.class,
                () -> service.transfer(10L, 10L, 2L, BigDecimal.ONE)
        );

        assertNoChanges();
        verify(accountRepository, never()).findByIdForUpdate(any());
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void rejectsMissingAccount(Operation operation) {
        when(accountRepository.findByIdForUpdate(10L))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> perform(operation, BigDecimal.ONE)
        );

        assertNoChanges();
    }

    @Test
    void rejectsMissingTransferDestination() {
        when(accountRepository.findByIdForUpdate(20L))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> service.transfer(10L, 20L, 2L, BigDecimal.ONE)
        );

        assertNoChanges();
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void rejectsCustomerWithoutOwnership(Operation operation) {
        when(ownerRepository.existsByIdAndOwnershipStatus(
                new AccountOwnerId(10L, 2L),
                "ACCEPTED"
        )).thenReturn(false);

        ResourceNotFoundException exception = assertThrows(
                ResourceNotFoundException.class,
                () -> perform(operation, BigDecimal.ONE)
        );

        assertEquals("Account not found.", exception.getMessage());

        verifyNoInteractions(accountRepository, transactionRepository);
        verify(ownerRepository, never()).findById(any(AccountOwnerId.class));
        assertNoChanges();
    }

    static Stream<Arguments> unacceptedOwnerships() {
        return Stream.of(Operation.values()).flatMap(operation ->
                Stream.of(null, "INVITED", "DECLINED", "UNKNOWN")
                        .map(status -> Arguments.of(operation, status))
        );
    }

    @ParameterizedTest
    @MethodSource("unacceptedOwnerships")
    void rejectsUnacceptedOwner(Operation operation, String status) {
        // The preliminary check passed, but the later ownership check rejects it.
        ownership.setOwnershipStatus(status);

        assertThrows(
                ResourceNotFoundException.class,
                () -> perform(operation, BigDecimal.ONE)
        );

        verify(accountRepository).findByIdForUpdate(10L);
        assertNoChanges();
    }

    static Stream<Arguments> inactiveAccounts() {
        return Stream.of(Operation.values()).flatMap(operation ->
                Stream.of(null, "PENDING", "DENIED", "CANCELLED")
                        .map(status -> Arguments.of(operation, status))
        );
    }

    @ParameterizedTest
    @MethodSource("inactiveAccounts")
    void rejectsInactiveAccount(Operation operation, String status) {
        source.setStatus(status);

        assertThrows(
                BadRequestException.class,
                () -> perform(operation, BigDecimal.ONE)
        );

        assertNoChanges();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"PENDING", "DENIED", "CANCELLED"})
    void rejectsInactiveTransferDestination(String status) {
        destination.setStatus(status);

        assertThrows(
                BadRequestException.class,
                () -> service.transfer(10L, 20L, 2L, BigDecimal.ONE)
        );

        assertNoChanges();
    }

    @ParameterizedTest
    @EnumSource(
            value = Operation.class,
            names = {"WITHDRAWAL", "TRANSFER"}
    )
    void rejectsInsufficientFunds(Operation operation) {
        assertThrows(
                BadRequestException.class,
                () -> perform(operation, new BigDecimal("100.01"))
        );

        assertNoChanges();
    }

    @ParameterizedTest
    @EnumSource(
            value = Operation.class,
            names = {"WITHDRAWAL", "TRANSFER"}
    )
    void permitsUsingExactAvailableBalance(Operation operation) {
        perform(operation, new BigDecimal("100.00"));

        assertEquals(new BigDecimal("0.00"), source.getBalance());
        verify(transactionRepository)
                .saveAndFlush(any(BankTransactionEntity.class));
    }

    @ParameterizedTest
    @EnumSource(
            value = Operation.class,
            names = {"DEPOSIT", "TRANSFER"}
    )
    void rejectsReceivingBalanceOverflow(Operation operation) {
        AccountEntity receiving =
                operation == Operation.DEPOSIT ? source : destination;

        BigDecimal maximum = new BigDecimal("9999999999999.99");
        receiving.setBalance(maximum);

        BigDecimal originalSource = source.getBalance();
        BigDecimal originalDestination = destination.getBalance();

        assertThrows(
                BadRequestException.class,
                () -> perform(operation, new BigDecimal("0.01"))
        );

        assertEquals(originalSource, source.getBalance());
        assertEquals(originalDestination, destination.getBalance());
        verify(accountRepository, never()).save(any(AccountEntity.class));
        verifyNoInteractions(transactionRepository);
    }

    @ParameterizedTest
    @EnumSource(
            value = Operation.class,
            names = {"DEPOSIT", "TRANSFER"}
    )
    void permitsBalanceExactlyAtMaximum(Operation operation) {
        AccountEntity receiving =
                operation == Operation.DEPOSIT ? source : destination;
        receiving.setBalance(new BigDecimal("9999999999999.98"));

        perform(operation, new BigDecimal("0.01"));

        assertEquals(
                new BigDecimal("9999999999999.99"),
                receiving.getBalance()
        );
    }

    @Test
    void permitsMaximumDepositIntoEmptyAccount() {
        source.setBalance(new BigDecimal("0.00"));
        BigDecimal maximum = new BigDecimal("9999999999999.99");

        service.deposit(10L, 2L, maximum);

        assertEquals(maximum, source.getBalance());
        verify(transactionRepository)
                .saveAndFlush(any(BankTransactionEntity.class));
    }

    @Test
    void reverseTransferStillLocksLowerIdFirst() {
        actor.setRole("ADMIN");

        AccountResponseDTO response = service.transfer(
                20L, 10L, 2L, new BigDecimal("25.00")
        );

        var order = inOrder(accountRepository);
        order.verify(accountRepository).findByIdForUpdate(10L);
        order.verify(accountRepository).findByIdForUpdate(20L);

        assertEquals(new BigDecimal("125.00"), source.getBalance());
        assertEquals(new BigDecimal("25.00"), destination.getBalance());
        assertEquals(Long.valueOf(20L), response.getAccountId());

        ArgumentCaptor<BankTransactionEntity> captor =
                ArgumentCaptor.forClass(BankTransactionEntity.class);
        verify(transactionRepository).saveAndFlush(captor.capture());

        assertSame(destination, captor.getValue().getSourceAccount());
        assertSame(source, captor.getValue().getDestinationAccount());
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void propagatesUserLookupFailure(Operation operation) {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(userRepository.findById(2L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> perform(operation, BigDecimal.ONE)
                )
        );

        assertNoChanges();
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void propagatesAccountLockFailure(Operation operation) {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.findByIdForUpdate(10L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> perform(operation, BigDecimal.ONE)
                )
        );

        assertNoChanges();
    }

    @Test
    void secondLockFailureDoesNotChangeEitherBalance() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.findByIdForUpdate(20L)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.transfer(10L, 20L, 2L, BigDecimal.ONE)
                )
        );

        assertNoChanges();
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void propagatesOwnershipLookupFailure(Operation operation) {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(ownerRepository.findById(new AccountOwnerId(10L, 2L)))
                .thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> perform(operation, BigDecimal.ONE)
                )
        );

        assertNoChanges();
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void accountSaveFailureDoesNotReturnSuccess(Operation operation) {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.save(source)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> perform(operation, BigDecimal.ONE)
                )
        );

        verifyNoInteractions(transactionRepository);
    }

    @Test
    void destinationSaveFailureDoesNotReturnSuccess() {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(accountRepository.save(destination)).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> service.transfer(10L, 20L, 2L, BigDecimal.ONE)
                )
        );

        verifyNoInteractions(transactionRepository);
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void transactionSaveFailureDoesNotReturnSuccess(Operation operation) {
        var failure = new DataAccessResourceFailureException("Unavailable");
        when(transactionRepository.saveAndFlush(any(BankTransactionEntity.class)))
                .thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> perform(operation, BigDecimal.ONE)
                )
        );

        // Mockito does not roll back Java objects.
        // This checks error propagation, not database rollback.
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void checksOwnershipBeforeAcquiringAccountLocks(Operation operation) {
        perform(operation, BigDecimal.ONE);

        var order = inOrder(ownerRepository, accountRepository);

        order.verify(ownerRepository).existsByIdAndOwnershipStatus(
                new AccountOwnerId(10L, 2L),
                "ACCEPTED"
        );

        order.verify(accountRepository).findByIdForUpdate(10L);

        if (operation == Operation.TRANSFER) {
            order.verify(accountRepository).findByIdForUpdate(20L);
        }

        order.verify(ownerRepository).findById(
                new AccountOwnerId(10L, 2L)
        );
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void rejectsOwnershipMissingAfterPreliminaryCheck(Operation operation) {
        when(ownerRepository.findById(new AccountOwnerId(10L, 2L)))
                .thenReturn(Optional.empty());

        assertThrows(
                ResourceNotFoundException.class,
                () -> perform(operation, BigDecimal.ONE)
        );

        assertNoChanges();
    }

    @ParameterizedTest
    @EnumSource(Operation.class)
    void preliminaryOwnershipLookupFailureDoesNotLockAccounts(
            Operation operation
    ) {
        var failure =
                new DataAccessResourceFailureException("Unavailable");

        when(ownerRepository.existsByIdAndOwnershipStatus(
                new AccountOwnerId(10L, 2L),
                "ACCEPTED"
        )).thenThrow(failure);

        assertSame(
                failure,
                assertThrows(
                        DataAccessResourceFailureException.class,
                        () -> perform(operation, BigDecimal.ONE)
                )
        );

        verifyNoInteractions(accountRepository, transactionRepository);
        assertNoChanges();
    }

    @ParameterizedTest
    @ValueSource(longs = {10L, 999L})
    void inaccessibleSourceDoesNotRevealWhetherAccountExists(Long accountId) {
        when(ownerRepository.existsByIdAndOwnershipStatus(
                new AccountOwnerId(accountId, 2L),
                "ACCEPTED"
        )).thenReturn(false);

        ResourceNotFoundException exception = assertThrows(
                ResourceNotFoundException.class,
                () -> service.transfer(
                        accountId,
                        20L,
                        2L,
                        BigDecimal.ONE
                )
        );

        assertEquals("Account not found.", exception.getMessage());
        verifyNoInteractions(accountRepository, transactionRepository);
    }

    private AccountResponseDTO perform(
            Operation operation,
            BigDecimal amount
    ) {
        return perform(operation, amount, 10L, 20L, 2L);
    }

    private AccountResponseDTO perform(
            Operation operation,
            BigDecimal amount,
            Long accountId,
            Long destinationId,
            Long userId
    ) {
        return switch (operation) {
            case DEPOSIT -> service.deposit(accountId, userId, amount);
            case WITHDRAWAL -> service.withdraw(accountId, userId, amount);
            case TRANSFER ->
                    service.transfer(accountId, destinationId, userId, amount);
        };
    }

    private void assertNoChanges() {
        assertEquals(new BigDecimal("100.00"), source.getBalance());
        assertEquals(new BigDecimal("50.00"), destination.getBalance());
        verify(accountRepository, never()).save(any(AccountEntity.class));
        verifyNoInteractions(transactionRepository);
    }

    private BankUserEntity user(Long id, String role) {
        BankUserEntity user = new BankUserEntity();
        user.setUserId(id);
        user.setRole(role);
        return user;
    }

    private AccountEntity account(
            Long id,
            String balance,
            BankUserEntity applicant
    ) {
        AccountEntity account = new AccountEntity("INDIVIDUAL", applicant);
        account.setAccountId(id);
        account.setBalance(new BigDecimal(balance));
        account.setStatus("APPROVED");
        return account;
    }
}
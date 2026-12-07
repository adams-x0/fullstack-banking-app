package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerId;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccountServiceTest {

    @InjectMocks
    private AccountService accountService;

    // Money operations moved into this shared service.
    @InjectMocks
    private TransactionService transactionService;

    @Mock
    private UserRepository userRepository;

    @Mock
    private AccountRepository accountRepository;

    @Mock
    private AccountOwnerRepository ownerRepository;


    @Test
    void depositNegativeAmount() {
        BankUserEntity admin = user("ADMIN");
        when(userRepository.findById(10L))
                .thenReturn(Optional.of(admin));

        BadRequestException exception = assertThrows(
                BadRequestException.class,
                () -> transactionService.deposit(
                        1L, 10L, new BigDecimal("-10.00")
                )
        );

        assertEquals(
                "Amount must be greater than zero.",
                exception.getMessage()
        );

        // Invalid amounts are rejected before loading an account.
        verifyNoInteractions(accountRepository);
    }

    @Test
    void withdrawInsufficientFunds() {
        BankUserEntity admin = user("ADMIN");
        AccountEntity account = account("APPROVED");

        when(userRepository.findById(10L))
                .thenReturn(Optional.of(admin));
        when(accountRepository.findByIdForUpdate(1L))
                .thenReturn(Optional.of(account));

        BadRequestException exception = assertThrows(
                BadRequestException.class,
                () -> transactionService.withdraw(
                        1L, 10L, new BigDecimal("600.00")
                )
        );

        assertEquals("Insufficient funds.", exception.getMessage());
        assertUnchanged(account);
    }

    @Test
    void withdrawCustomerWithoutOwnership() {
        BankUserEntity customer = user("CUSTOMER");

        when(userRepository.findById(10L))
                .thenReturn(Optional.of(customer));

        when(ownerRepository.existsByIdAndOwnershipStatus(
                new AccountOwnerId(1L, 10L),
                "ACCEPTED"
        )).thenReturn(false);

        ResourceNotFoundException exception = assertThrows(
                ResourceNotFoundException.class,
                () -> transactionService.withdraw(
                        1L, 10L, new BigDecimal("100.00")
                )
        );

        assertEquals("Account not found.", exception.getMessage());

        // Reject the request before loading or locking the account.
        verifyNoInteractions(accountRepository);
        verify(ownerRepository, never())
                .findById(any(AccountOwnerId.class));
    }

    @Test
    void withdrawInvalidAccountStatus() {
        BankUserEntity admin = user("ADMIN");
        AccountEntity account = account("CANCELLED");

        when(userRepository.findById(10L))
                .thenReturn(Optional.of(admin));
        when(accountRepository.findByIdForUpdate(1L))
                .thenReturn(Optional.of(account));

        BadRequestException exception = assertThrows(
                BadRequestException.class,
                () -> transactionService.withdraw(
                        1L, 10L, new BigDecimal("100.00")
                )
        );

        assertEquals(
                "Money operations require approved accounts.",
                exception.getMessage()
        );

        assertUnchanged(account);
    }

    @Test
    void findAccountByIdFail() {
        when(accountRepository.findByAccountId(999L))
                .thenReturn(Optional.empty());

        ResourceNotFoundException exception = assertThrows(
                ResourceNotFoundException.class,
                () -> accountService.getAccountByAccountId(999L)
        );

        assertEquals("Account not found", exception.getMessage());
    }

    private BankUserEntity user(String role) {
        BankUserEntity user = new BankUserEntity();
        user.setUserId(10L);
        user.setRole(role);
        return user;
    }

    private AccountEntity account(String status) {
        AccountEntity account = new AccountEntity();
        account.setAccountId(1L);
        account.setBalance(new BigDecimal("500.00"));
        account.setStatus(status);
        return account;
    }

    private void assertUnchanged(AccountEntity account) {
        assertEquals(new BigDecimal("500.00"), account.getBalance());
        verify(accountRepository, never()).save(any(AccountEntity.class));
    }
}
package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.TransactionRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerId;
import com.bankingApp.banking_app.repository.entity.BankTransactionEntity;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;

import org.springframework.security.access.AccessDeniedException;

@Service
public class TransactionService {

//    Maximum value supported by NUMERIC(15, 2)
    private static final BigDecimal MAX_AMOUNT =
        new BigDecimal("9999999999999.99");

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final AccountOwnerRepository ownerRepository;
    private final TransactionRepository transactionRepository;

    public TransactionService(
            UserRepository userRepository,
            AccountRepository accountRepository,
            AccountOwnerRepository ownerRepository,
            TransactionRepository transactionRepository
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.ownerRepository = ownerRepository;
        this.transactionRepository = transactionRepository;
    }

    @Transactional
    public AccountResponseDTO deposit(
            Long accountId,
            Long authenticatedId,
            BigDecimal amount
    ) {
        BankUserEntity actor = requireActor(authenticatedId);
        validateAccountId(accountId);
        BigDecimal money = validateAmount(amount);

// Reject unauthorized customers before acquiring an account lock.
        requireOwnershipBeforeLock(actor, accountId);

        AccountEntity account = lockAccount(accountId);

// Keep the ownership check inside the locked operation as well.
        requireOwnershipIfCustomer(actor, account);
        requireApproved(account);

        BigDecimal newBalance = account.getBalance().add(money);
        requireBalanceWithinLimit(newBalance);

        account.setBalance(newBalance);
        accountRepository.save(account);

        recordTransaction("DEPOSIT", money, null, account, actor);

        return AccountResponseDTO.from(account);
    }

    @Transactional
    public AccountResponseDTO withdraw(
            Long accountId,
            Long authenticatedUserId,
            BigDecimal amount
    ) {
        BankUserEntity actor = requireActor(authenticatedUserId);
        validateAccountId(accountId);
        BigDecimal money = validateAmount(amount);

// Reject unauthorized customers before acquiring an account lock.
        requireOwnershipBeforeLock(actor, accountId);

        AccountEntity account = lockAccount(accountId);

// Keep the ownership check inside the locked operation as well.
        requireOwnershipIfCustomer(actor, account);
        requireApproved(account);
        requireSufficientFunds(account, money);

        account.setBalance(account.getBalance().subtract(money));
        accountRepository.save(account);

        recordTransaction("WITHDRAWAL", money, account, null, actor);

        return AccountResponseDTO.from(account);
    }

    @Transactional
    public AccountResponseDTO transfer(
            Long sourceAccountId,
            Long destinationAccountId,
            Long authenticatedUserId,
            BigDecimal amount
    ) {
        BankUserEntity actor = requireActor(authenticatedUserId);
        validateAccountId(sourceAccountId);
        validateAccountId(destinationAccountId);

        if (sourceAccountId.equals(destinationAccountId)) {
            throw new BadRequestException(
                    "Source and Destination accounts must be different."
            );
        }

        BigDecimal money = validateAmount(amount);

        // Check ownership of the sending account before locking either account.
        requireOwnershipBeforeLock(actor, sourceAccountId);

//        Every transfer locks in the same order.
        Long firstId = Math.min(sourceAccountId, destinationAccountId);
        Long secondId = Math.max(sourceAccountId, destinationAccountId);

        AccountEntity first = lockAccount(firstId);
        AccountEntity second = lockAccount(secondId);

        AccountEntity source =
                sourceAccountId.equals(firstId) ? first : second;
        AccountEntity destination =
                destinationAccountId.equals(firstId) ? first : second;

//        Customers must own the account money leaves.
//        They do not need ownership of the receiving account.
        requireOwnershipIfCustomer(actor, source);

        requireApproved(source);
        requireApproved(destination);
        requireSufficientFunds(source, money);

        BigDecimal destinationBalance =
                destination.getBalance().add(money);
        requireBalanceWithinLimit(destinationBalance);

//        Complete all validation before changing either balance.
        source.setBalance(source.getBalance().subtract(money));
        destination.setBalance(destinationBalance);

        accountRepository.save(source);
        accountRepository.save(destination);

        recordTransaction("TRANSFER", money, source, destination, actor);

//        Return the sender's account, not another customer's balance.
        return AccountResponseDTO.from(source);
    }

    private BankUserEntity requireActor(Long authenticatedUserId) {
        if (authenticatedUserId == null || authenticatedUserId <= 0) {
            throw new AccessDeniedException(
                    "A valid authenticated user is required."
            );
        }

        BankUserEntity actor = userRepository.findById(authenticatedUserId)
                .orElseThrow(() -> new AccessDeniedException(
                        "A valid authenticated user is required."
                ));

        if (!"CUSTOMER".equals(actor.getRole())
                && !"ADMIN".equals(actor.getRole())) {
            throw new AccessDeniedException(
                    "Only customers and admins can perform money operations."
            );
        }

        return actor;
    }

    private void validateAccountId(Long accountId) {
        if (accountId == null || accountId <= 0) {
            throw new BadRequestException(
                    "A valid account ID is required."
            );
        }
    }

    private BigDecimal validateAmount(BigDecimal amount) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BadRequestException(
                    "Amount must be greater than zero."
            );
        }

        if (amount.compareTo(MAX_AMOUNT) > 0) {
            throw new BadRequestException(
                    "Amount exceeds the supported limit."
            );
        }

        try {
//            Permit trailing zeros, but never round fractional cents.
            return amount.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException exception) {
            throw new BadRequestException(
                    "Amount must not contain fractional cents."
            );
        }
    }

    private AccountEntity lockAccount(Long accountId) {
        return accountRepository.findByIdForUpdate(accountId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Account not found."
                ));
    }

    private void requireOwnershipIfCustomer(
            BankUserEntity actor,
            AccountEntity account
    ) {
        if ("ADMIN".equals(actor.getRole())) {
            return;
        }

        var ownership = ownerRepository.findById(
                new AccountOwnerId(
                        account.getAccountId(),
                        actor.getUserId()
                )
        ).orElseThrow(() ->
                new ResourceNotFoundException("Account not found.")
        );

        if (!"ACCEPTED".equals(ownership.getOwnershipStatus())) {
            throw new ResourceNotFoundException("Account not found.");
        }
    }

    private void requireApproved(AccountEntity account) {
        if (!"APPROVED".equals(account.getStatus())) {
            throw new BadRequestException(
                    "Money operations require approved accounts."
            );
        }
    }

    private void requireSufficientFunds(
            AccountEntity source,
            BigDecimal amount
    ) {
        if (source.getBalance().compareTo(amount) < 0) {
            throw new BadRequestException("Insufficient funds.");
        }
    }

    private void requireBalanceWithinLimit(BigDecimal balance) {
        if (balance.compareTo(MAX_AMOUNT) > 0) {
            throw new BadRequestException(
                    "The operation would exceed the maximum account balance."
            );
        }
    }

    private void recordTransaction(
            String type,
            BigDecimal amount,
            AccountEntity source,
            AccountEntity destination,
            BankUserEntity actor
    ) {
        BankTransactionEntity transaction = new BankTransactionEntity(
                type,
                amount,
                source,
                destination,
                actor
        );

//        Flush pending account changes and the transaction record.
//        A database failure propagates and rolls back the transaction.
        transactionRepository.saveAndFlush(transaction);
    }

    private void requireOwnershipBeforeLock(
            BankUserEntity actor,
            Long accountId
    ) {
        if ("ADMIN".equals(actor.getRole())) {
            return;
        }

        boolean acceptedOwner =
                ownerRepository.existsByIdAndOwnershipStatus(
                        new AccountOwnerId(accountId, actor.getUserId()),
                        "ACCEPTED"
                );

        if (!acceptedOwner) {
            // Use the same response for missing and inaccessible accounts.
            throw new ResourceNotFoundException("Account not found.");
        }
    }

}

package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.exception.UnauthorizedException;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerEntity;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.Set;

@Service
public class AccountService {


    private final UserRepository userRepository;
    private final AccountRepository accountRepository;

    public AccountService(
            UserRepository userRepository,
            AccountRepository accountRepository
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
    }


    public AccountEntity getAccountByAccountId(long accountId) {
        return accountRepository.findByAccountId(accountId)
                .orElseThrow(() -> new ResourceNotFoundException("Account not found"));
    }

    /**TASK 2 - JT
     * 2.1 Approving/denying accounts
     * */
    @Transactional
    public AccountEntity approveAccount(long accountId, long reviewerId) {

        BankUserEntity reviewer = userRepository.findById(reviewerId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Reviewer not found."
                ));

        // Both employees and admins may review account applications.
        if (!"EMPLOYEE".equals(reviewer.getRole())
                && !"ADMIN".equals(reviewer.getRole())) {
            throw new UnauthorizedException(
                    "Only employees and admins can approve accounts."
            );
        }

        // Use the same account lock as invitation acceptance/decline.
        // The lock stays held until this transaction finishes.
        AccountEntity account = accountRepository.findByIdForUpdate(accountId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Account not found."
                ));

        if (!"PENDING".equals(account.getStatus())) {
            throw new BadRequestException(
                    "Only pending accounts can be approved."
            );
        }

        if ("JOINT".equals(account.getAccountType())) {
            validateJointOwnerships(account);
        } else if (!"INDIVIDUAL".equals(account.getAccountType())) {
            throw new BadRequestException(
                    "Unsupported account type."
            );
        }

        // Change review information only after all checks pass.
        account.setStatus("APPROVED");
        account.setReviewedBy(reviewer);
        account.setReviewedAt(OffsetDateTime.now(ZoneOffset.UTC));

        return accountRepository.save(account);
    }

    /**TASK 2 - JT
     * 2.1 Approving/denying accounts
     * */
    @Transactional
    public AccountEntity denyAccount(long accountId, long reviewerId) {

        BankUserEntity reviewer = userRepository.findById(reviewerId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Reviewer not found."
                ));

        // Both employees and admins can deny pending applications.
        if (!"EMPLOYEE".equals(reviewer.getRole())
                && !"ADMIN".equals(reviewer.getRole())) {
            throw new UnauthorizedException(
                    "Only employees and admins can deny accounts."
            );
        }

        // Coordinate with approval and invitation responses.
        AccountEntity account = accountRepository.findByIdForUpdate(accountId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Account not found."
                ));

        if (!"PENDING".equals(account.getStatus())) {
            throw new BadRequestException(
                    "Only pending accounts can be denied."
            );
        }

        // Denial does not require invited customers to accept first.
        // Keep ownership records unchanged for history.
        account.setStatus("DENIED");
        account.setReviewedBy(reviewer);
        account.setReviewedAt(OffsetDateTime.now(ZoneOffset.UTC));

        return accountRepository.save(account);
    }

    @Transactional
    public AccountEntity cancelAccount(long accountId, long adminId) {

        BankUserEntity admin = userRepository.findById(adminId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Admin not found."
                ));

        if (!"ADMIN".equals(admin.getRole())) {
            throw new UnauthorizedException(
                    "Only admins can cancel accounts."
            );
        }

        // Coordinate cancellation with money operations and account reviews.
        AccountEntity account = accountRepository.findByIdForUpdate(accountId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Account not found."
                ));

        if (!"PENDING".equals(account.getStatus())
                && !"APPROVED".equals(account.getStatus())) {
            throw new BadRequestException(
                    "Only pending or approved accounts can be cancelled."
            );
        }

        if (account.getBalance().compareTo(BigDecimal.ZERO) != 0) {
            throw new BadRequestException(
                    "Account balance must be zero before cancellation."
            );
        }

        account.setStatus("CANCELLED");
        account.setCancelledBy(admin);
        account.setCancelledAt(OffsetDateTime.now(ZoneOffset.UTC));

        // Preserve reviewedBy and reviewedAt:
        // pending accounts keep them null;
        // approved accounts retain their original review history.
        return accountRepository.save(account);
    }

    private void validateJointOwnerships(AccountEntity account) {

        Set<AccountOwnerEntity> ownerships = account.getOwnerships();

        if (ownerships == null || ownerships.size() < 2) {
            throw new BadRequestException(
                    "A joint account requires at least two accepted owners."
            );
        }

        Set<Long> ownerIds = new HashSet<>();

        for (AccountOwnerEntity ownership : ownerships) {
            if (ownership == null
                    || ownership.getUser() == null
                    || ownership.getUser().getUserId() == null) {
                throw new BadRequestException(
                        "The joint account contains an invalid ownership record."
                );
            }

            if (!"ACCEPTED".equals(ownership.getOwnershipStatus())) {
                throw new BadRequestException(
                        "All joint-account owners must accept before approval."
                );
            }

            ownerIds.add(ownership.getUser().getUserId());
        }

        // Count distinct users, not just ownership objects.
        if (ownerIds.size() < 2) {
            throw new BadRequestException(
                    "A joint account requires at least two distinct owners."
            );
        }

        if (account.getAppliedBy() == null
                || !ownerIds.contains(account.getAppliedBy().getUserId())) {
            throw new BadRequestException(
                    "The applicant must be an accepted owner."
            );
        }
    }
}
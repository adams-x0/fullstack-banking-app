package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountApplicationResponseDTO;
import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerId;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Service
public class AccountApplicationService {

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final AccountOwnerRepository ownerRepository;

    public AccountApplicationService(
            UserRepository userRepository,
            AccountRepository accountRepository,
            AccountOwnerRepository ownerRepository
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.ownerRepository = ownerRepository;
    }

    @Transactional
    public AccountApplicationResponseDTO applyForIndividualAccount (
            Long authenticatedUserId
    ) {
//        This ID must come from the authenticated principal.
        if (authenticatedUserId == null || authenticatedUserId <= 0) {
            throw new AccessDeniedException(
                    "A valid authenticated customer is required."
            );
        }

//        Reload the user so the decision uses the current database role.
        BankUserEntity applicant = userRepository
                .findById(authenticatedUserId)
                .orElseThrow(() -> new AccessDeniedException(
                        "A valid authenticated customer is required."
                ));

        if (!"CUSTOMER".equals(applicant.getRole())) {
            throw new AccessDeniedException(
                    "Only customers can apply for an individual account."
            );
        }

//        Use one timestamp for the application and initial ownership.
        OffsetDateTime applicationTime = OffsetDateTime.now(ZoneOffset.UTC);

        AccountEntity account =
                new AccountEntity("INDIVIDUAL", applicant);

        account.setStatus("PENDING");
        account.setBalance(new BigDecimal("0.00"));
        account.setAppliedAt(applicationTime);

        AccountEntity savedAccount = accountRepository.save(account);

//        The applicant already consents to owning their individual account.
        AccountOwnerEntity ownership = new AccountOwnerEntity(
                savedAccount,
                applicant,
                "ACCEPTED",
                applicationTime,
                applicationTime
        );

        ownership.setId(new AccountOwnerId(
                savedAccount.getAccountId(),
                applicant.getUserId()
        ));

//        Flush both pending inserts while still inside this transaction.
//        Flushing sends SQL; it does not commit the transaction.
        ownerRepository.saveAndFlush(ownership);

        return new AccountApplicationResponseDTO(
                savedAccount.getAccountId(),
                savedAccount.getAccountType(),
                savedAccount.getStatus(),
                savedAccount.getBalance(),
                applicant.getUserId(),
                savedAccount.getAppliedAt(),
                ownership.getOwnershipStatus()
        );

    }
}

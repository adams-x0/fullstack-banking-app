package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.JointAccountApplicationResponseDTO;
import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerId;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

import java.util.List;

@Service
public class JointAccountApplicationService {

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final AccountOwnerRepository ownerRepository;

    public JointAccountApplicationService(
            UserRepository userRepository,
            AccountRepository accountRepository,
            AccountOwnerRepository ownerRepository
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.ownerRepository = ownerRepository;
    }

    @Transactional
    public JointAccountApplicationResponseDTO apply(
            Long authenticatedUserId,
            String invitedUsername
    ) {
//        The controller obtains this ID from the authenticated session
        if (authenticatedUserId == null || authenticatedUserId <= 0) {
            throw new AccessDeniedException(
                    "A valid authenticated customer is required."
            );
        }

        BankUserEntity applicant = userRepository
                .findById(authenticatedUserId)
                .orElseThrow(() -> new AccessDeniedException(
                        "A valid authenticated customer is required."

                ));

        if (!"CUSTOMER".equals(applicant.getRole())) {
            throw new AccessDeniedException(
                    "Only customers can apply for a joint account."
            );
        }

//        Validate here as well as in the DTO so callers of the service
//        cannot bypass this requirement.
        if (invitedUsername == null
                || invitedUsername.isBlank()
                || invitedUsername.length() > 50) {
            throw new BadRequestException(
                    "Provide an invited customer's username of up to 50 characters."
            );
        }

//        Keep the same exact username matching used by registration/login.
        BankUserEntity invitedUser = userRepository
                .findByUsername(invitedUsername)
                .orElseThrow(() -> new BadRequestException(
                        "The selected user is not an eligible customer."
                ));

        if (!"CUSTOMER".equals(invitedUser.getRole())) {
            throw new BadRequestException(
                    "The selected user is not an eligible customer."
            );
        }

//        Compare IDs, rather than relying only on username text.
        if (applicant.getUserId().equals(invitedUser.getUserId())) {
            throw new BadRequestException(
                    "You cannot invite yourself to a joint account."
            );
        }

        OffsetDateTime applicationTime =
                OffsetDateTime.now(ZoneOffset.UTC);

        AccountEntity account = new AccountEntity("JOINT", applicant);
        account.setStatus("PENDING");
        account.setBalance(new BigDecimal("0.00"));
        account.setAppliedAt(applicationTime);

        AccountEntity savedAccount = accountRepository.save(account);

        AccountOwnerEntity applicantOwnership = new AccountOwnerEntity(
                savedAccount,
                applicant,
                "ACCEPTED",
                applicationTime,
                applicationTime
        );

        applicantOwnership.setId(new AccountOwnerId(
                savedAccount.getAccountId(),
                applicant.getUserId()
        ));

        AccountOwnerEntity invitedOwnership = new AccountOwnerEntity(
                savedAccount,
                invitedUser,
                "INVITED",
                applicationTime,
                null
        );

        invitedOwnership.setId(new AccountOwnerId(
                savedAccount.getAccountId(),
                invitedUser.getUserId()
        ));

//        Save both ownership records in the same transaction as the account.
//        A persistence failure must propagate so the transaction rolls back.
        ownerRepository.saveAllAndFlush(
            List.of(applicantOwnership, invitedOwnership)
        );

        return new JointAccountApplicationResponseDTO(
                savedAccount.getAccountId(),
                savedAccount.getAccountType(),
                savedAccount.getStatus(),
                savedAccount.getBalance(),
                applicant.getUserId(),
                invitedUser.getUserId(),
                savedAccount.getAppliedAt(),
                applicantOwnership.getOwnershipStatus(),
                invitedOwnership.getOwnershipStatus()
        );
    }
}

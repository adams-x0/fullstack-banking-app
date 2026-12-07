package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountInvitationDecisionResponseDTO;
import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.InvitationConflictException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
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

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Service
public class AccountInvitationDecisionService {

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;
    private final AccountOwnerRepository ownerRepository;

    public AccountInvitationDecisionService(
            UserRepository userRepository,
            AccountRepository accountRepository,
            AccountOwnerRepository ownerRepository
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
        this.ownerRepository = ownerRepository;
    }

//    Both locks and the ownership update run in one transaction.
    @Transactional
    public AccountInvitationDecisionResponseDTO respond(
            Long authenticatedUserId,
            Long accountId,
            boolean accept
    ) {
        if (authenticatedUserId == null || authenticatedUserId <= 0) {
            throw new AccessDeniedException(
                    "A valid authenticated customer is required."
            );
        }

        if (accountId == null || accountId <= 0) {
            throw new BadRequestException(
                    "A valid account ID is required."
            );
        }

        BankUserEntity customer = userRepository
                .findById(authenticatedUserId)
                .orElseThrow(() -> new AccessDeniedException(
                        "A valid authenticated customer is required."
                ));

        if (!"CUSTOMER".equals(customer.getRole())) {
            throw new AccessDeniedException(
                    "Only customers can respond to account invitations."
            );
        }

//        Always lock the account before its ownership record.
        AccountEntity account = accountRepository
                .findByIdForUpdate(accountId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Invitation not found."
                ));

//        The user ID comes from the Logged-in session, not request data.
        AccountOwnerId ownershipId = new AccountOwnerId(
                accountId,
                authenticatedUserId
        );

        AccountOwnerEntity ownership = ownerRepository
                .findByIdForUpdate(ownershipId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Invitation not found."
                ));

        if (!"JOINT".equals(account.getAccountType())
                || !"PENDING".equals(account.getStatus())) {
            throw new InvitationConflictException(
                    "Only pending joint-account invitations can be answered."
            );
        }

        if (!"INVITED".equals(ownership.getOwnershipStatus())) {
            throw new InvitationConflictException(
                    "This invitation has already been answered."
            );
        }

        ownership.setOwnershipStatus(
                accept ? "ACCEPTED" : "DECLINED"
        );
        ownership.setRespondedAt(
                OffsetDateTime.now(ZoneOffset.UTC)
        );

//        Flush now so database errors surface before returning a response.
        ownerRepository.saveAndFlush(ownership);

//        Approval remains a separate employee/admin operation.
        return new  AccountInvitationDecisionResponseDTO(
                account.getAccountId(),
                authenticatedUserId,
                ownership.getOwnershipStatus(),
                ownership.getRespondedAt(),
                account.getStatus()
        );

    }
}

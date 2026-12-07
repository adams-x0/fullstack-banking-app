package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountInvitationResponseDTO;
import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerEntity;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.stereotype.Service;

import org.springframework.security.access.AccessDeniedException;
import java.util.List;

@Service
public class AccountInvitationService {
    private final UserRepository userRepository;
    private final AccountOwnerRepository ownerRepository;

    public AccountInvitationService(
            UserRepository userRepository,
            AccountOwnerRepository ownerRepository
    ) {
        this.userRepository = userRepository;
        this.ownerRepository = ownerRepository;
    }
//    A transaction is a unit of database work. This label says: "Run this whole method inside one transaction, and it will only read, never write." This helps performance and keeps the database session open during the method.
    @Transactional(readOnly = true)
    public List<AccountInvitationResponseDTO> getPendingInvitations(
            Long authenticatedUserId
    ) {
        if (authenticatedUserId == null || authenticatedUserId <= 0) {
            throw new AccessDeniedException(
                    "A valid authenticated customer is required."
            );
        }

        BankUserEntity customer = userRepository
                .findById(authenticatedUserId)
//        () -> new AccessDeniedException(...): a lambda, a tiny function that creates the exception only when needed.
                .orElseThrow(() -> new AccessDeniedException(
                        "A valid authenticated customer is required."
                ));

        if (!"CUSTOMER".equals(customer.getRole())) {
            throw new AccessDeniedException(
                    "Only customers can view their account invitations."
            );
        }

//        The query is restricted to the authenticated customer's ID.
        return ownerRepository
                .findPendingInvitations(authenticatedUserId)
                .stream()
//        this::toResponse is shorthand for "call my toResponse method on each item."
                .map(this::toResponse)
                .toList();
    }

    private AccountInvitationResponseDTO toResponse(
            AccountOwnerEntity ownership
    ) {
        AccountEntity account = ownership.getAccount();
        BankUserEntity applicant = account.getAppliedBy();

        return new AccountInvitationResponseDTO(
                account.getAccountId(),
                account.getAccountType(),
                account.getStatus(),
                applicant.getUserId(),
                applicant.getUsername(),
                ownership.getOwnershipStatus(),
                ownership.getInvitedAt()
        );
    }
}

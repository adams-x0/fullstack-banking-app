package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.AccountOwnerId;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.security.access.AccessDeniedException;
import java.util.List;

@Service
public class CustomerAccountService {

    private final UserRepository userRepository;
    private  final AccountOwnerRepository ownerRepository;

    public CustomerAccountService(
            UserRepository userRepository,
            AccountOwnerRepository ownerRepository
    ) {
        this.userRepository = userRepository;
        this.ownerRepository = ownerRepository;
    }

    @Transactional(readOnly = true)
    public List<AccountResponseDTO> getMyAccounts(Long authenticatedUserId) {
        requireCustomer(authenticatedUserId);

        return ownerRepository
                .findAccountsByAcceptedOwner(authenticatedUserId)
                .stream()
                .map(AccountResponseDTO::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public AccountResponseDTO getMyAccount(
            Long authenticatedUserId,
            Long accountId
    ) {
        requireCustomer(authenticatedUserId);

        if (accountId == null || accountId <= 0) {
            throw new BadRequestException(
                    "A valid account ID is required."
            );
        }

//        Look up ownership using the authenticated customer's ID.
//        Never accept a customer ID from the request.
        var ownership = ownerRepository.findById(
                new AccountOwnerId(accountId, authenticatedUserId)
        ).filter(record ->
                "ACCEPTED".equals(record.getOwnershipStatus())
        ).orElseThrow(() -> new ResourceNotFoundException(
                "Account not found."
        ));

//        Mapping happens inside the transaction so lazy relationships
//        can be read safely.

        return AccountResponseDTO.from(ownership.getAccount());
    }

    private void requireCustomer(Long authenticatedUserId) {
        if (authenticatedUserId == null || authenticatedUserId <= 0) {
            throw new AccessDeniedException(
                    "A valid authenticated customer is required."
            );
        }

        BankUserEntity customer = userRepository
                .findById(authenticatedUserId)
                .orElseThrow(() -> new AccessDeniedException(
                        "A valid authenticated customer is required."
                ));

        if (!"CUSTOMER".equals(customer.getRole())) {
            throw new AccessDeniedException(
                    "Only customers can use customer account viewing."
            );
        }
    }
}

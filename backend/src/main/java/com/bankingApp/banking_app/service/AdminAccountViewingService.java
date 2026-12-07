package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.AccountResponseDTO;
import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.repository.AccountRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class AdminAccountViewingService {

    private final UserRepository userRepository;
    private final AccountRepository accountRepository;

    public AdminAccountViewingService(
            UserRepository userRepository,
            AccountRepository accountRepository
    ) {
        this.userRepository = userRepository;
        this.accountRepository = accountRepository;
    }

    @Transactional(readOnly = true)
    public List<AccountResponseDTO> getAllAccounts(Long authenticatedUserId) {
        requireAdmin(authenticatedUserId);

        return accountRepository.findAllForAdminView()
                .stream()
                .map(AccountResponseDTO::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public AccountResponseDTO getAccount(
            Long authenticatedUserId,
            Long accountId
    ) {
        requireAdmin(authenticatedUserId);

        if (accountId == null || accountId <= 0) {
            throw new BadRequestException(
                    "A valid account ID is required."
            );
        }

        var account = accountRepository.findForAdminViewById(accountId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Account not found."
                ));

        return AccountResponseDTO.from(account);
    }

    private void requireAdmin(Long userId) {
        if (userId == null || userId <= 0) {
            throw new AccessDeniedException(
                    "A valid authenticated admin is required."
            );
        }

        var user = userRepository.findById(userId)
                .orElseThrow(() -> new AccessDeniedException(
                        "A valid authenticated admin is required."
                ));

        if (!"ADMIN".equals(user.getRole())) {
            throw new AccessDeniedException(
                    "Only admins can use the all-accounts view."
            );
        }
    }
}
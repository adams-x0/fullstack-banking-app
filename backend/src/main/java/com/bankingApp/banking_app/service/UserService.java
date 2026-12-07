package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.CustomerAccountDTO;
import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class UserService {

    private final UserRepository userRepository;

    public UserService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Transactional(readOnly = true)
    public List<CustomerAccountDTO> findAllCustomersWithAccountsDetails(
            Long authenticatedUserId
    ) {
        requireStaff(authenticatedUserId);
        return userRepository.findAllCustomersWithAccountsDetails();
    }

    private void requireStaff(Long authenticatedUserId) {
        if (authenticatedUserId == null || authenticatedUserId <= 0) {
            throw new AccessDeniedException(
                    "A valid authenticated staff user is required."
            );
        }

        BankUserEntity staff = userRepository.findById(authenticatedUserId)
                .orElseThrow(() -> new AccessDeniedException(
                        "A valid authenticated staff user is required."
                ));

        // Read the current database role instead of trusting an old session.
        if (!"EMPLOYEE".equals(staff.getRole())
                && !"ADMIN".equals(staff.getRole())) {
            throw new AccessDeniedException(
                    "Only employees and admins can view customer information."
            );
        }
    }

    public BankUserEntity getUserByUserId(long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found")
                );
    }
}
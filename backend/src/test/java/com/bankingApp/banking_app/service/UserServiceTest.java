package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.exception.ResourceNotFoundException;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.BankUserEntity;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.OffsetDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

import com.bankingApp.banking_app.controller.dto.CustomerAccountDTO;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.access.AccessDeniedException;

@ExtendWith(MockitoExtension.class)
public class UserServiceTest {


    @Mock
    UserRepository userRepository;


    @InjectMocks
    private UserService userService;



    @Test
    @DisplayName("Bank User found success")
    public void findUserSuccess() {
        long userId = 1L;

        BankUserEntity expected = new BankUserEntity(
                "jeff", userId, OffsetDateTime.now(), "john@example.com", "ADMIN","bezos", "hashedpassword123","jeffbezos"
        );

        when(userRepository.findById(userId))
                .thenReturn(Optional.of(expected));

        BankUserEntity actual = userService.getUserByUserId(userId);
        assertEquals(expected, actual);
    }



    @Test
    @DisplayName("User not found given their ID")
    public void findUserFail() {

        // Arrange
        long userId = 999L;
        when(userRepository.findById(userId)).thenReturn(Optional.empty());

        // Act & Assert
        ResourceNotFoundException exception = assertThrows(ResourceNotFoundException.class, () -> userService.getUserByUserId(userId));

        assertEquals("User not found", exception.getMessage());
    }

    @Test
    void customerViewIncludesLastNameAndEmail() {
        stubStaff("EMPLOYEE");
        CustomerAccountDTO customer = new CustomerAccountDTO(
                1L,
                "customer_one",
                "Test",
                "Customer",
                "customer.one@example.com",
                "CUSTOMER",
                10L,
                "INDIVIDUAL",
                new BigDecimal("125.50"),
                "APPROVED"
        );

        when(userRepository.findAllCustomersWithAccountsDetails())
                .thenReturn(List.of(customer));

        var result = userService.findAllCustomersWithAccountsDetails(50L);

        assertEquals(1, result.size());
        assertEquals("Customer", result.get(0).getLastName());
        assertEquals(
                "customer.one@example.com",
                result.get(0).getEmail()
        );
        assertEquals(
                new BigDecimal("125.50"),
                result.get(0).getBalance()
        );

        verify(userRepository).findAllCustomersWithAccountsDetails();
    }

    @Test
    void customerWithoutAccountRemainsInResponse() {
        stubStaff("EMPLOYEE");
        CustomerAccountDTO customer = new CustomerAccountDTO(
                1L,
                "customer_one",
                "Test",
                "Customer",
                "customer.one@example.com",
                "CUSTOMER",
                null,
                null,
                null,
                null
        );

        when(userRepository.findAllCustomersWithAccountsDetails())
                .thenReturn(List.of(customer));

        var result = userService.findAllCustomersWithAccountsDetails(50L);

        assertEquals(1, result.size());
        assertEquals(
                "customer.one@example.com",
                result.get(0).getEmail()
        );
        assertNull(result.get(0).getAccountId());
        assertNull(result.get(0).getBalance());

        verify(userRepository).findAllCustomersWithAccountsDetails();
    }

    @Test
    void returnsEmptyCustomerList() {
        stubStaff("EMPLOYEE");
        when(userRepository.findAllCustomersWithAccountsDetails())
                .thenReturn(List.of());

        var result = userService.findAllCustomersWithAccountsDetails(50L);

        assertTrue(result.isEmpty());

        verify(userRepository).findAllCustomersWithAccountsDetails();
    }

    private BankUserEntity stubStaff(String role) {
        BankUserEntity staff = new BankUserEntity();
        staff.setUserId(50L);
        staff.setRole(role);

        when(userRepository.findById(50L))
                .thenReturn(Optional.of(staff));

        return staff;
    }

    @ParameterizedTest
    @ValueSource(strings = {"EMPLOYEE", "ADMIN"})
    void allowsBothStaffRoles(String role) {
        stubStaff(role);

        when(userRepository.findAllCustomersWithAccountsDetails())
                .thenReturn(List.of());

        var result = userService.findAllCustomersWithAccountsDetails(50L);

        assertTrue(result.isEmpty());
        verify(userRepository).findById(50L);
        verify(userRepository).findAllCustomersWithAccountsDetails();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(longs = {0L, -1L})
    void rejectsInvalidAuthenticatedUserId(Long userId) {
        assertThrows(
                AccessDeniedException.class,
                () -> userService.findAllCustomersWithAccountsDetails(userId)
        );

        verifyNoInteractions(userRepository);
    }

    @Test
    void rejectsMissingStaffUser() {
        when(userRepository.findById(50L))
                .thenReturn(Optional.empty());

        assertThrows(
                AccessDeniedException.class,
                () -> userService.findAllCustomersWithAccountsDetails(50L)
        );

        verify(userRepository, never())
                .findAllCustomersWithAccountsDetails();
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"CUSTOMER", "", "UNKNOWN"})
    void rejectsNonStaffRole(String role) {
        stubStaff(role);

        assertThrows(
                AccessDeniedException.class,
                () -> userService.findAllCustomersWithAccountsDetails(50L)
        );

        verify(userRepository, never())
                .findAllCustomersWithAccountsDetails();
    }

    @ParameterizedTest
    @ValueSource(strings = {"EMPLOYEE", "ADMIN"})
    void rejectsAccessAfterStaffRoleIsRemoved(String originalRole) {
        BankUserEntity staff = stubStaff(originalRole);

        when(userRepository.findAllCustomersWithAccountsDetails())
                .thenReturn(List.of());

        // The first request is allowed.
        userService.findAllCustomersWithAccountsDetails(50L);

        // Simulate the database returning the changed role on the next request.
        staff.setRole("CUSTOMER");

        assertThrows(
                AccessDeniedException.class,
                () -> userService.findAllCustomersWithAccountsDetails(50L)
        );

        verify(userRepository, times(2)).findById(50L);

        // Customer information was queried only before the role changed.
        verify(userRepository, times(1))
                .findAllCustomersWithAccountsDetails();
    }


}

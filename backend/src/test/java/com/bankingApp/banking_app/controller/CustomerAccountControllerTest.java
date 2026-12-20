package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.CustomerAccountService;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class CustomerAccountControllerTest {

    private final CustomerAccountService service = mock(CustomerAccountService.class);
    private final CustomerAccountController controller = new CustomerAccountController(service);
    private final BankUserPrincipal customerY =
            new BankUserPrincipal(8L, "customerY", "test-only", "CUSTOMER");

    @Test
    void refusesListAndDetailWhenTheCookieIdentityDiffersFromTheViewIdentity() {
        // The UI still expects Customer X, but Spring authenticated Customer Y.
        ResponseStatusException listError = assertThrows(
                ResponseStatusException.class,
                () -> controller.getMyAccounts(customerY, 7L)
        );
        ResponseStatusException detailError = assertThrows(
                ResponseStatusException.class,
                () -> controller.getMyAccount(82L, customerY, 7L)
        );

        assertEquals(HttpStatus.CONFLICT, listError.getStatusCode());
        assertEquals(HttpStatus.CONFLICT, detailError.getStatusCode());

        // Reject before the service can read any of Customer Y's data.
        verifyNoInteractions(service);
    }

    @Test
    void usesThePrincipalForMatchingRequestsAndExistingClients() {
        controller.getMyAccounts(customerY, 8L);
        controller.getMyAccount(82L, customerY, null);

        verify(service).getMyAccounts(8L);
        verify(service).getMyAccount(8L, 82L);
    }
}
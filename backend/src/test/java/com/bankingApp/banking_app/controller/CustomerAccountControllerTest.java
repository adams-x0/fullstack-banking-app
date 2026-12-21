package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.repository.AccountOwnerRepository;
import com.bankingApp.banking_app.repository.UserRepository;
import com.bankingApp.banking_app.repository.entity.*;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.AccountInvitationService;
import com.bankingApp.banking_app.service.TransactionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class CustomerAccountControllerTest {
    private static final String HEADER = "X-Expected-User-Id";
    private static final String ROOT = "/api/accounts";
    @Autowired MockMvc mvc;
    @MockitoBean UserRepository users;
    @MockitoBean AccountOwnerRepository owners;
    @MockitoBean AccountInvitationService invitations;
    @MockitoBean TransactionService transactions;

    private MockHttpSession session(String role) {
        var user = new BankUserPrincipal(8L, "test", "unused", role);
        var authentication = UsernamePasswordAuthenticationToken.authenticated(user, null, user.getAuthorities());
        var session = new MockHttpSession();
        session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY,
                new SecurityContextImpl(authentication));
        return session;
    }

    @BeforeEach
    void customer() {
        var customer = new BankUserEntity();
        customer.setUserId(8L);
        customer.setRole("CUSTOMER");
        when(users.findById(8L)).thenReturn(Optional.of(customer));
        var account = new AccountEntity();
        account.setAccountId(82L);
        account.setAppliedBy(customer);
        var owner = new AccountOwnerEntity();
        owner.setAccount(account);
        owner.setOwnershipStatus("ACCEPTED");
        when(owners.findById(new AccountOwnerId(82L, 8L))).thenReturn(Optional.of(owner));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "/82", "/invitations"})
    void reads(String path) throws Exception {
        var customer = session("CUSTOMER");
        mvc.perform(get(ROOT + path).session(customer)).andExpect(status().isOk());
        mvc.perform(get(ROOT + path).session(customer).header(HEADER, "8")).andExpect(status().isOk());
        mvc.perform(get(ROOT + path).session(customer).header(HEADER, "7"))
                .andExpect(status().isConflict())
                .andExpect(content().json("""
                        {"code":"SESSION_CHANGED","message":"Your session has changed. Please refresh before continuing.","fieldErrors":{}}
                        """));
        mvc.perform(get(ROOT + path).header(HEADER, "7")).andExpect(status().isUnauthorized());
        for (String role : new String[]{"ADMIN", "EMPLOYEE"}) {
            mvc.perform(get(ROOT + path).session(session(role)).header(HEADER, "7"))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
        }
    }

    @ParameterizedTest
    @ValueSource(strings = {"", " ", "abc", "0", "-1", "+1", "9223372036854775808", "8,7"})
    void invalidHeader(String value) throws Exception {
        mvc.perform(get(ROOT).session(session("CUSTOMER")).header(HEADER, value))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.fieldErrors").isMap());
        verifyNoInteractions(owners);
    }

    @Test
    void matchingHeaderDoesNotGrantOwnership() throws Exception {
        mvc.perform(get(ROOT + "/99").session(session("CUSTOMER")).header(HEADER, "8"))
                .andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("RESOURCE_NOT_FOUND"));
        verify(owners).findById(new AccountOwnerId(99L, 8L));
    }

    @Test
    void mismatchStopsWritesEvenWithValidCsrf() throws Exception {
        var customer = session("CUSTOMER");
        var request = mvc.perform(get("/api/auth/csrf").session(customer)).andReturn().getRequest();
        var token = (CsrfToken) request.getAttribute(CsrfToken.class.getName());
        for (String path : new String[]{"/82/deposit", "/82/withdraw", "/transfer",
                "/invitations/82/accept", "/invitations/82/decline", "/applications/individual", "/applications/joint"}) {
            mvc.perform(post(ROOT + path).session(customer).header(HEADER, "7")
                            .header(token.getHeaderName(), token.getToken()))
                    .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SESSION_CHANGED"));
        }
        verifyNoInteractions(transactions);
    }
}

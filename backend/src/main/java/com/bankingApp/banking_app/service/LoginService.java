package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.LoginRequestDTO;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

//Take the username and password from the login request and ask Spring Security to authenticate them.
@Service
public class LoginService {
    private final AuthenticationManager authenticationManager;

    public LoginService(AuthenticationManager authenticationManager) {
        this.authenticationManager = authenticationManager;
    }

    public Authentication login(LoginRequestDTO request) {

        // This token represents credentials that have not yet been verified.
        Authentication credentials =
                UsernamePasswordAuthenticationToken.unauthenticated(
                        request.username(),
                        request.password()
                );

//        Returns authenticated user information on success.
//        Throws an authentication exception on failure.
        return authenticationManager.authenticate(credentials);
    }
}

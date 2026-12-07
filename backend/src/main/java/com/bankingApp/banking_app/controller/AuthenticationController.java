package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.CsrfResponseDTO;
import com.bankingApp.banking_app.controller.dto.LoginRequestDTO;
import com.bankingApp.banking_app.controller.dto.LoginResponseDTO;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import com.bankingApp.banking_app.service.LoginService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthenticationController {

//    Used to authenticate users.
    private final LoginService loginService;
//    Used to save authentication into the session.
    private final SecurityContextRepository securityContextRepository;
//    Used to run security actions after login.
    private final SessionAuthenticationStrategy sessionAuthenticationStrategy;

    public AuthenticationController(
            LoginService loginService,
            SecurityContextRepository securityContextRepository,
            SessionAuthenticationStrategy sessionAuthenticationStrategy
    ) {
        this.loginService = loginService;
        this.securityContextRepository = securityContextRepository;
        this.sessionAuthenticationStrategy = sessionAuthenticationStrategy;
    }

    @GetMapping("/csrf")
    public CsrfResponseDTO csrf(CsrfToken csrfToken) {
        return new CsrfResponseDTO(
                csrfToken.getHeaderName(),
                csrfToken.getToken()
        );
    }

    @PostMapping("/login")
    public LoginResponseDTO login(
            @Valid @RequestBody LoginRequestDTO loginRequest,
            HttpServletRequest request,
            HttpServletResponse response
    ) {
        Authentication authentication = loginService.login(loginRequest);

//        Apply session fixation protection and clear the old CSRF token.
        sessionAuthenticationStrategy.onAuthentication(
                authentication,
                request,
                response
        );

//        Create a new context rather than modifying a shared one
        SecurityContext context =
                SecurityContextHolder.createEmptyContext();

        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);

//        This is what makes authentication survive the current request.
        securityContextRepository.saveContext(context, request, response);

        return toResponse(
                (BankUserPrincipal) authentication.getPrincipal()
        );
    }

    @GetMapping("/me")
    public LoginResponseDTO currentUser(
//            Give me the currently authenticated user.
            @AuthenticationPrincipal BankUserPrincipal principal
    ) {
        return toResponse(principal);
    }

    private LoginResponseDTO toResponse(BankUserPrincipal principal) {

//        Select the application's role, excluding any other authorities
//        Spring Security may attach to the authentication.

        String role = principal.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .filter(authority -> authority.startsWith("ROLE_"))
                .map(authority -> authority.substring("ROLE_".length()))
                .findFirst()
                .orElseThrow(() ->
                        new IllegalStateException("Authenticated user has no role.")
                );

        return new LoginResponseDTO(
                principal.getUserId(),
                principal.getUsername(),
                role
        );
    }
}

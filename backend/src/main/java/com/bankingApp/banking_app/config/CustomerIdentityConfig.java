package com.bankingApp.banking_app.config;

import com.bankingApp.banking_app.exception.BadRequestException;
import com.bankingApp.banking_app.exception.SessionChangedException;
import com.bankingApp.banking_app.security.BankUserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Check the UI's expectation after Spring Security and before any customer read or write. */
@Configuration
public class CustomerIdentityConfig implements WebMvcConfigurer, HandlerInterceptor {
    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(this).addPathPatterns("/api/accounts", "/api/accounts/**");
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        var values = request.getHeaders("X-Expected-User-Id");
        // Existing clients still go through the controller's normal service authorization.
        if (!values.hasMoreElements()) return true;

        if (!(request.getUserPrincipal() instanceof Authentication auth)
                || !(auth.getPrincipal() instanceof BankUserPrincipal principal)
                || !request.isUserInRole("CUSTOMER")) {
            throw new AccessDeniedException("Customer session required.");
        }

        String value = values.nextElement();
        long expected;
        try {
            if (values.hasMoreElements() || !value.matches("[0-9]+")) {
                throw new NumberFormatException();
            }
            expected = Long.parseLong(value);
            if (expected <= 0) throw new NumberFormatException();
        } catch (NumberFormatException invalid) {
            throw new BadRequestException("Expected a single positive user ID.");
        }

        // The header can veto a request. It never selects the acting user.
        if (!principal.getUserId().equals(expected)) throw new SessionChangedException();
        return true;
    }
}

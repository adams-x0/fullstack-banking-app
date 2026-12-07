package com.bankingApp.banking_app.config;

import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.CompositeSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;

import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

import java.util.List;

@Configuration
public class SecurityConfig {

    @Bean
    public SecurityContextRepository securityContextRepository() {
        // Stores authentication in the HTTP session.
        return new HttpSessionSecurityContextRepository();
//        This object saves and loads the authenticated user from the HTTP session.
    }

    @Bean
    public CsrfTokenRepository csrfTokenRepository() {
        // Stores the expected CSRF token in the HTTP session.
        return new HttpSessionCsrfTokenRepository();
//        Stores expected CSRF tokens in session memory.
    }

    @Bean
    public SessionAuthenticationStrategy sessionAuthenticationStrategy(
            CsrfTokenRepository csrfTokenRepository
    ) {
        return new CompositeSessionAuthenticationStrategy(
                List.of(
                        // Changes an existing session ID after login.
                        // This protects against session fixation.
                        new ChangeSessionIdAuthenticationStrategy(),

                        // Clears the pre-login CSRF token.
                        new CsrfAuthenticationStrategy(csrfTokenRepository)
                )
        );
//        Creates a bean responsible for actions executed after successful login.
    }


    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            SecurityContextRepository securityContextRepository,
            CsrfTokenRepository csrfTokenRepository
    ) throws Exception {

        http
                .csrf(csrf -> csrf
                        .csrfTokenRepository(csrfTokenRepository)

                        // Preserve the existing registration exception.
                        // Login and logout still require a CSRF token.
//                        Disable CSRF only for:
                        .ignoringRequestMatchers("/api/auth/register")
                )

                .securityContext(context -> context
                        .securityContextRepository(securityContextRepository)
                        .requireExplicitSave(true)
                )

                .sessionManagement(session -> session
                        .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                )

                // An API does not need to remember a protected URL
                // and redirect the user there after login.
                .requestCache(cache -> cache.disable())

                .authorizeHttpRequests(authorize -> authorize
                        .dispatcherTypeMatchers(DispatcherType.ERROR)
                        .permitAll()

                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/auth/register",
                                "/api/auth/login"
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/auth/csrf"
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/v1/bank/customers"
                        ).hasAnyRole("EMPLOYEE", "ADMIN")

                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/v1/bank/accounts/*/approve",
                                "/api/v1/bank/accounts/*/deny"
                        ).hasAnyRole("EMPLOYEE", "ADMIN")

                        .requestMatchers(
                                "/api/v1/bank/**"
                        ).hasRole("ADMIN")

                        .anyRequest().authenticated()
                )

                .formLogin(form -> form.disable())
                .httpBasic(basic -> basic.disable())

                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(
                                (request, response, exception) ->
                                        writeSecurityError(
                                                response,
                                                HttpServletResponse.SC_UNAUTHORIZED,
                                                """
                                                {
                                                  "code": "AUTHENTICATION_REQUIRED",
                                                  "message": "Please log in to access this resource.",
                                                  "fieldErrors": {}
                                                }
                                                """
                                        )
                        )
                        .accessDeniedHandler(
                                (request, response, exception) ->
                                        writeSecurityError(
                                                response,
                                                HttpServletResponse.SC_FORBIDDEN,
                                                """
                                                {
                                                  "code": "ACCESS_DENIED",
                                                  "message": "You do not have permission to perform this operation.",
                                                  "fieldErrors": {}
                                                }
                                                """
                                        )
                        )
                )

                // Spring Security handles this endpoint.
                // No logout controller or service is needed.
                .logout(logout -> logout
                        .logoutUrl("/api/auth/logout")
                        .invalidateHttpSession(true)
                        .clearAuthentication(true)
                        .deleteCookies("JSESSIONID")
                        .logoutSuccessHandler(
                                (request, response, authentication) ->
                                        response.setStatus(204)
                        )
                        .permitAll()
                );

        return http.build();
    }

    private void writeSecurityError(
            HttpServletResponse response,
            int status,
            String json
    ) throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType("application/json");
        response.getWriter().write(json);
    }
}
package com.bankingApp.banking_app.exception;

import com.bankingApp.banking_app.controller.dto.ApiErrorDTO;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.authentication.AuthenticationServiceException;
import org.springframework.security.authentication.password.CompromisedPasswordException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import org.springframework.security.core.AuthenticationException;

import org.springframework.security.access.AccessDeniedException;
import java.util.LinkedHashMap;
import java.util.Map;

//This tells Spring:
//
//        "Watch all controllers. If an exception is thrown, see if one of my @ExceptionHandler methods can handle it."
@RestControllerAdvice
public class GlobalExceptionHandler {

//    If validation fails (DTO), call this method.
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorDTO> handleValidation(
            MethodArgumentNotValidException exception
    ) {
        Map<String, String> fieldErrors = new LinkedHashMap<>();

        exception.getBindingResult().getFieldErrors().forEach(error ->
                fieldErrors.putIfAbsent(
                    error.getField(),
                    error.getDefaultMessage()
                )
        );

        return ResponseEntity.badRequest().body(
                new ApiErrorDTO(
                        "VALIDATION_FAILED",
                        "Please correct the incorrect fields.",
                        fieldErrors
                )
        );
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorDTO> handleUnreadableRequest(
            HttpMessageNotReadableException exception
    ) {
        return error(
            HttpStatus.BAD_REQUEST,
            "INVALID_REQUEST",
                "Request body is missing or contains invalid JSON."
        );
    }

    @ExceptionHandler(DuplicateUsernameException.class)
    public ResponseEntity<ApiErrorDTO> handleDuplicateUsername(
            DuplicateUsernameException exception
    ) {
        return error(
                HttpStatus.CONFLICT,
                "USERNAME_TAKEN",
                exception.getMessage()
        );
    }

    @ExceptionHandler(CompromisedPasswordException.class)
    public ResponseEntity<ApiErrorDTO> handleCompromisedPassword(
            CompromisedPasswordException exception
    ) {
        return error(
                HttpStatus.BAD_REQUEST,
                "PASSWORD_COMPROMISED",
                "This password has appeared in a data breach. "
                    + "Please choose a different password."
        );
    }

    @ExceptionHandler(PasswordCheckUnavailableException.class)
    public ResponseEntity<ApiErrorDTO> handlePasswordCheckUnavailable(
            PasswordCheckUnavailableException exception
    ) {
        return error(
                HttpStatus.SERVICE_UNAVAILABLE,
                "PASSWORD_CHECK_UNAVAILABLE",
                exception.getMessage()
        );
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ApiErrorDTO> handleDatabaseFailure(
            DataAccessException exception
    ) {
//        Do not expose SQL, constraint details, or connection information.
        return error(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "DATABASE_ERROR",
                "The database operation could not be completed."
        );
    }

    @ExceptionHandler(AuthenticationServiceException.class)
    public ResponseEntity<ApiErrorDTO> handleAuthenticationUnavailable(
            AuthenticationServiceException exception
    ) {
//        A database or authentication infrastructure failure
//        should not be reported as an incorrect password.

        return error(
                HttpStatus.SERVICE_UNAVAILABLE,
                "AUTHENTICATION_UNAVAILABLE",
                "Login is temporarily unavailable. Please try again."
        );
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiErrorDTO> handleAuthenticationFailure(
            AuthenticationException exception
    ) {
//        Do not reveal the username exists.
        return error(
                HttpStatus.UNAUTHORIZED,
                "INVALID_CREDENTIALS",
                "Invalid username or password."
        );
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiErrorDTO> handleAccessDenied(
            AccessDeniedException exception
    ) {
        return error(
                HttpStatus.FORBIDDEN,
                "ACCESS_DENIED",
                "You do not have permission to perform this operation."
        );
    }

    private ResponseEntity<ApiErrorDTO> error(
            HttpStatus status,
            String code,
            String message
    ) {
        return ResponseEntity.status(status).body(
                new ApiErrorDTO(code, message, Map.of())
        );
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ApiErrorDTO> handleResourceNotFound(
            ResourceNotFoundException exception
    ) {
        return error(
                HttpStatus.NOT_FOUND,
                "RESOURCE_NOT_FOUND",
                exception.getMessage()
        );
    }

    @ExceptionHandler(BadRequestException.class)
    public ResponseEntity<ApiErrorDTO> handleBadRequest(
            BadRequestException exception
    ) {
        return error(
                HttpStatus.BAD_REQUEST,
                "BAD_REQUEST",
                exception.getMessage()
        );
    }

    @ExceptionHandler(UnauthorizedException.class)
    public ResponseEntity<ApiErrorDTO> handleUnauthorizedOperation(
            UnauthorizedException exception
    ) {
        // This custom exception describes a forbidden operation,
        // rather than a missing login.
        return error(
                HttpStatus.FORBIDDEN,
                "ACCESS_DENIED",
                "You do not have permission to perform this operation."
        );
    }

    @ExceptionHandler(SessionChangedException.class)
    public ResponseEntity<ApiErrorDTO> handleSessionChanged(SessionChangedException exception) {
        return error(HttpStatus.CONFLICT, "SESSION_CHANGED", exception.getMessage());
    }

    @ExceptionHandler(InvitationConflictException.class)
    public ResponseEntity<ApiErrorDTO> handleInvitationConflict(
            InvitationConflictException exception
    ) {
        return error(
                HttpStatus.CONFLICT,
                "INVITATION_CONFLICT",
                exception.getMessage()
        );
    }
}

package com.bankingApp.banking_app.exception;

/**
 * Exception received if you try actions you are prohibited from
 * e.g., Customer approving their own account status.
 * */
public class UnauthorizedException extends RuntimeException {

    public UnauthorizedException(String message) {
        super(message);
    }
}
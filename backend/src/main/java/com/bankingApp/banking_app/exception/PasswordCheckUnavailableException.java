package com.bankingApp.banking_app.exception;

public class PasswordCheckUnavailableException extends RuntimeException {
    public PasswordCheckUnavailableException() {
        super("Password checking is temporarily unavailable. Please try again.");
    }

    public PasswordCheckUnavailableException(Throwable cause) {
        super(
                "Password checking is temporarily unavailable. Please try again.",
                cause
        );
    }
}

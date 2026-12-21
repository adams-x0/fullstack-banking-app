package com.bankingApp.banking_app.exception;

public class SessionChangedException extends RuntimeException {
    public SessionChangedException() {
        super("Your session has changed. Please refresh before continuing.");
    }
}

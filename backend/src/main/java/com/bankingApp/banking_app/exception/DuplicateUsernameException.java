package com.bankingApp.banking_app.exception;

public class DuplicateUsernameException extends IllegalArgumentException{
    public DuplicateUsernameException() {
        super("Username is already taken.");
    }

    public DuplicateUsernameException(Throwable cause) {
        super("Username is already taken.", cause);
    }
}

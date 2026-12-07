package com.bankingApp.banking_app.exception;


/**
 * Use this exeption in case you try to access non existing data from database
 * */
public class ResourceNotFoundException extends RuntimeException {

    public ResourceNotFoundException(String message) {
        super(message);
    }
}
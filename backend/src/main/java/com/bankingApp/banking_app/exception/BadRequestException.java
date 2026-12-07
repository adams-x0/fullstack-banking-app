package com.bankingApp.banking_app.exception;

/**
 * BadRequestException means that the client sent a request that the server cannot process because the request violates a rule or contains invalid information
 *
 * i.e., HTTP status code 400 – Bad Request
 * */
public class BadRequestException extends RuntimeException {

    public BadRequestException(String message) {
        super(message);
    }
}
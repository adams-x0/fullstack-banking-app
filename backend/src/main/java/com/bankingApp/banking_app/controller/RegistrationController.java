package com.bankingApp.banking_app.controller;

import com.bankingApp.banking_app.controller.dto.RegisterRequestDTO;
import com.bankingApp.banking_app.controller.dto.UserResponseDTO;
import com.bankingApp.banking_app.service.RegistrationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

// Marks this class as a REST controller.
// Return values are automatically serialized to JSON.
@RestController

// Common URL prefix for all endpoints in this controller.
@RequestMapping("/api/auth")
public class RegistrationController {

    // Business logic is delegated to the service layer.
    private final RegistrationService registrationService;

    // Constructor injection.
    // Spring automatically provides the RegistrationService bean.
    public RegistrationController(RegistrationService registrationService) {
        this.registrationService = registrationService;
    }

    // Handles POST /api/auth/register
    // Returns HTTP 201 Created on successful registration.
//    UserResponseDTO becomes the response body.
//    Separately, Spring also sends an HTTP status code.
//    So the actual HTTP response looks like:
//    HTTP/1.1 201 Created
//    Content-Type: application/json
//
//    {
//        "id": 1,
//            "username": "john123",
//            "email": "john@example.com"
//    }
// @Valid checks the request DTO before calling the service.
    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public UserResponseDTO register(
//            Read JSON request body and convert it into
//            RegisterRequestDTO.
//            @Valid triggers Jakarta Bean Validation before the
//            service method is called.
            @Valid @RequestBody RegisterRequestDTO request
    ) {
//        Controller delegates work to the service layer and
//        returns the resulting DTO to the client.
        return registrationService.register(request);
    }
}

//        RegistrationController is a thin REST controller responsible for handling user registration requests. It exposes the endpoint POST /api/auth/register, converts incoming JSON into a RegisterRequestDTO, and uses @Valid to ensure all validation rules pass before any business logic is executed. The controller delegates the actual registration process to RegistrationService, keeping business logic out of the web layer. Upon successful registration, it returns a UserResponseDTO and responds with HTTP 201 Created, indicating that a new user resource has been created successfully.

//        Postman JSON
//      ↓
//        @RequestBody
//      ↓
//        RegisterRequestDTO
//      ↓
//        RegistrationService
//      ↓
//        UserResponseDTO
//      ↓
//        @RestController
//      ↓
//        JSON
//      ↓
//        Postman

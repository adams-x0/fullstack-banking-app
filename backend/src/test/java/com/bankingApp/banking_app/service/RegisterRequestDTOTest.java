package com.bankingApp.banking_app.service;

import com.bankingApp.banking_app.controller.dto.RegisterRequestDTO;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

import java.lang.annotation.Annotation;
import java.util.Set;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class RegisterRequestDTOTest {

    private static ValidatorFactory validatorFactory;
    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
//        Use the real validation provider, not a mock.
        validatorFactory = Validation.buildDefaultValidatorFactory();
        validator = validatorFactory.getValidator();
    }

    @AfterAll
    static void closeValidator() {
        validatorFactory.close();
    }

    @ParameterizedTest(name = "{0} rejects missing input case {1}")
    @MethodSource("missingFields")
    void rejectsMissingRequiredFields(
            String field,
            String description,
            String value
    ) {
        // Arrange
        RegisterRequestDTO request = requestWith(field, value);

        // Act
        Set<ConstraintViolation<RegisterRequestDTO>> violations =
                validator.validate(request);

        // Assert
        assertViolation(violations, field, NotBlank.class);
    }

    static Stream<Arguments> missingFields() {
        return Stream.of(
                "username",
                "password",
                "firstName",
                "lastName",
                "email"
        ).flatMap(field -> Stream.of(
                Arguments.of(field, "null", null),
                Arguments.of(field, "empty", ""),
                Arguments.of(field, "whitespace", "   ")
        ));
    }

    @ParameterizedTest(name = "{0} rejects length {1}")
    @MethodSource("invalidLengths")
    void rejectsInvalidLengths(
            String field,
            int length,
            String value
    ) {
        // Arrange
        RegisterRequestDTO request = requestWith(field, value);

        // Act
        Set<ConstraintViolation<RegisterRequestDTO>> violations =
                validator.validate(request);

        // Assert
        assertViolation(violations, field, Size.class);
    }

    static Stream<Arguments> invalidLengths() {
        return Stream.of(
                Arguments.of("username", 51, "u".repeat(51)),
                Arguments.of("firstName", 101, "a".repeat(101)),
                Arguments.of("lastName", 101, "b".repeat(101)),
                Arguments.of("password", 7, "Aa1" + "x".repeat(4)),
                Arguments.of("password", 129, "Aa1" + "x".repeat(126)),
                Arguments.of("email", 255, emailWithLength(255))
        );
    }

    @ParameterizedTest(name = "Password rejects {0}")
    @MethodSource("invalidPasswordPatterns")
    void rejectsPasswordsMissingRequiredCharacters(
            String description,
            String password
    ) {
        // Arrange
        RegisterRequestDTO request = requestWith("password", password);

        // Act
        Set<ConstraintViolation<RegisterRequestDTO>> violations =
                validator.validate(request);

        // Assert
        assertViolation(violations, "password", Pattern.class);

        // These samples satisfy the length rule.
        assertFalse(hasViolation(violations, "password", Size.class));
    }

    static Stream<Arguments> invalidPasswordPatterns() {
        return Stream.of(
                Arguments.of("missing uppercase", "password123"),
                Arguments.of("missing lowercase", "PASSWORD123"),
                Arguments.of("missing digit", "PasswordOnly")
        );
    }

    @ParameterizedTest(name = "Reject malformed email {0}")
    @MethodSource("invalidEmails")
    void rejectsMalformedEmails(String email) {
        // Arrange
        RegisterRequestDTO request = requestWith("email", email);

        // Act
        Set<ConstraintViolation<RegisterRequestDTO>> violations =
                validator.validate(request);

        // Assert
        assertViolation(violations, "email", Email.class);
    }

    static Stream<String> invalidEmails() {
        return Stream.of(
                "not-an-email",
                "@example.com",
                "adams@",
                "adams@@example.com",
                "ad ams@example.com"
        );
    }

    @ParameterizedTest(name = "Accept {0}")
    @MethodSource("validRequests")
    void acceptsValidRequests(
            String description,
            RegisterRequestDTO request
    ) {
        // Act
        Set<ConstraintViolation<RegisterRequestDTO>> violations =
                validator.validate(request);

        // Assert
        assertTrue(
                violations.isEmpty(),
                () -> "Unexpected violations: " + violations.stream()
                        .map(v -> v.getPropertyPath() + ": " + v.getMessage())
                        .toList()
        );
    }

    static Stream<Arguments> validRequests() {
        return Stream.of(
                Arguments.of(
                        "ordinary registration",
                        validRequest()
                ),
                Arguments.of(
                        "eight-character password",
                        requestWith("password", "Aa1xxxxx")
                ),
                Arguments.of(
                        "128-character password",
                        requestWith("password", "Aa1" + "x".repeat(125))
                ),
                Arguments.of(
                        "password containing spaces",
                        requestWith("password", "A strong password 123")
                ),
                Arguments.of(
                        "password containing special characters",
                        requestWith("password", "Strong!Password123")
                ),
                Arguments.of(
                        "50-character username",
                        requestWith("username", "u".repeat(50))
                ),
                Arguments.of(
                        "100-character first name",
                        requestWith("firstName", "a".repeat(100))
                ),
                Arguments.of(
                        "100-character last name",
                        requestWith("lastName", "b".repeat(100))
                ),
                Arguments.of(
                        "254-character email",
                        requestWith("email", emailWithLength(254))
                ),
                Arguments.of(
                        "hyphenated first name",
                        requestWith("firstName", "Anne-Marie")
                ),
                Arguments.of(
                        "last name containing an apostrophe",
                        requestWith("lastName", "O'Connor")
                )
        );
    }



    private static RegisterRequestDTO validRequest() {
        return new RegisterRequestDTO(
                "adams",
                "StrongPassword123",
                "Adams",
                "Ubini",
                "adams@example.com"
        );
    }

    // Change one field while keeping all other fields valid.
    private static RegisterRequestDTO requestWith(
            String field,
            String value
    ) {
        RegisterRequestDTO valid = validRequest();

        return new RegisterRequestDTO(
                field.equals("username") ? value : valid.username(),
                field.equals("password") ? value : valid.password(),
                field.equals("firstName") ? value : valid.firstName(),
                field.equals("lastName") ? value : valid.lastName(),
                field.equals("email") ? value : valid.email()
        );
    }

    // Keep the local part and individual domain labels within
    // their limits so we can test the overall email length.
    private static String emailWithLength(int length) {
        String prefix = "a".repeat(64)
                + "@"
                + "b".repeat(63)
                + "."
                + "c".repeat(63)
                + ".";

        return prefix + "d".repeat(length - prefix.length() - 4) + ".com";
    }

    private static void assertViolation(
            Set<ConstraintViolation<RegisterRequestDTO>> violations,
            String field,
//            Any class that represents a Java annotation.
            Class<? extends Annotation> annotationType
    ) {
        assertTrue(
                hasViolation(violations, field, annotationType),
                () -> "Expected " + annotationType.getSimpleName()
                        + " violation on " + field
        );
    }

    private static boolean hasViolation(
            Set<ConstraintViolation<RegisterRequestDTO>> violations,
            String field,
            Class<? extends Annotation> annotationType
    ) {
        return violations.stream().anyMatch(violation ->
                violation.getPropertyPath().toString().equals(field)
                        && violation.getConstraintDescriptor()
                        .getAnnotation()
                        .annotationType()
                        .equals(annotationType)
        );
    }

}

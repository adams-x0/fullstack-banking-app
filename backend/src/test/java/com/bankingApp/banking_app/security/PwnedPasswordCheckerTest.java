package com.bankingApp.banking_app.security;

import com.bankingApp.banking_app.exception.PasswordCheckUnavailableException;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.io.IOException;
import java.net.http.HttpTimeoutException;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

class PwnedPasswordCheckerTest {

    // Known SHA-1 of the test string "password":
    // 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
    private static final String PASSWORD = "password";

    private static final String URL =
            "https://api.pwnedpasswords.com/range/5BAA6";

    private static final String MATCHING_SUFFIX =
            "1E4C9B93F3F0682250B6CF8331B7EE68FD8";

    private MockRestServiceServer server;
    private PwnedPasswordChecker checker;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder()
                .baseUrl("https://api.pwnedpasswords.com/range/");

        server = MockRestServiceServer.bindTo(builder).build();
        checker = new PwnedPasswordChecker(builder.build());
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("validResponses")
    void interpretsValidResponses(
            String description,
            String response,
            boolean expectedCompromised
    ) {
        // Arrange: verify that only the hash prefix is in the request URL.
        server.expect(requestTo(URL))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess(response, MediaType.TEXT_PLAIN));

        // Act
        boolean compromised = checker.check(PASSWORD).isCompromised();

        // Assert
        assertEquals(expectedCompromised, compromised);
        server.verify();
    }

    static Stream<Arguments> validResponses() {
        String unrelatedSuffix = "0".repeat(35);

        return Stream.of(
                Arguments.of(
                        "matching suffix with positive count",
                        MATCHING_SUFFIX + ":12",
                        true
                ),
                Arguments.of(
                        "no matching suffix",
                        unrelatedSuffix + ":12",
                        false
                ),
                Arguments.of(
                        "matching suffix with zero count",
                        MATCHING_SUFFIX + ":0",
                        false
                ),
                Arguments.of(
                        "match among several CRLF-separated results",
                        unrelatedSuffix + ":4\r\n"
                                + MATCHING_SUFFIX + ":2\r\n",
                        true
                ),
                Arguments.of(
                        "lowercase hexadecimal suffix",
                        MATCHING_SUFFIX.toLowerCase(java.util.Locale.ROOT)
                                + ":1",
                        true
                )
        );
    }

    @ParameterizedTest(name = "HTTP {0} stops the check")
    @ValueSource(ints = {204, 302, 400, 401, 429, 500, 503})
    void rejectsUnsuccessfulHttpResponses(int status) {
        // Arrange
        server.expect(requestTo(URL))
                .andRespond(withStatus(HttpStatusCode.valueOf(status)));

        // Act
        PasswordCheckUnavailableException exception = assertThrows(
                PasswordCheckUnavailableException.class,
                () -> checker.check(PASSWORD)
        );

        // Assert
        assertEquals(
                "Password checking is temporarily unavailable. Please try again.",
                exception.getMessage()
        );

        server.verify();
    }

    @ParameterizedTest(name = "{0}")
    @MethodSource("networkFailures")
    void rejectsNetworkFailures(
            String description,
            IOException failure
    ) {
        // Arrange
        server.expect(requestTo(URL))
                .andRespond(withException(failure));

        // Act and Assert
        assertThrows(
                PasswordCheckUnavailableException.class,
                () -> checker.check(PASSWORD)
        );

        server.verify();
    }

    static Stream<Arguments> networkFailures() {
        return Stream.of(
                Arguments.of(
                        "connection failure",
                        new IOException("Connection failed")
                ),
                Arguments.of(
                        "timeout",
                        new HttpTimeoutException("Request timed out")
                )
        );
    }

    @ParameterizedTest(name = "Invalid response case {index}")
    @MethodSource("invalidResponses")
    void rejectsInvalidResponses(String response) {
        // Arrange
        server.expect(requestTo(URL))
                .andRespond(withSuccess(response, MediaType.TEXT_PLAIN));

        // Act and Assert
        assertThrows(
                PasswordCheckUnavailableException.class,
                () -> checker.check(PASSWORD)
        );

        server.verify();
    }

    static Stream<String> invalidResponses() {
        return Stream.of(
                "",
                "   ",
                "not-a-valid-result",
                MATCHING_SUFFIX + ":abc",
                MATCHING_SUFFIX + ":-1",
                "ABC:12",
                // Even a matching line must not hide an invalid response.
                MATCHING_SUFFIX + ":2\ninvalid-line"
        );
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {" ", "\t"})
    void rejectsMissingPasswordWithoutHttpRequest(String password) {
        // Act
        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class,
                () -> checker.check(password)
        );

        // Assert: no HTTP expectations were registered.
        assertEquals("Password is required.", exception.getMessage());
        server.verify();
    }
}
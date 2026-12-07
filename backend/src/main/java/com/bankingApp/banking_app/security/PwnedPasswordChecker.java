package com.bankingApp.banking_app.security;

import com.bankingApp.banking_app.exception.PasswordCheckUnavailableException;
import org.springframework.security.authentication.password.CompromisedPasswordChecker;
import org.springframework.security.authentication.password.CompromisedPasswordDecision;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

public class PwnedPasswordChecker implements CompromisedPasswordChecker {
    private final RestClient restClient;

    public PwnedPasswordChecker(RestClient restClient) {
        this.restClient = restClient;
    }

    @Override
    public CompromisedPasswordDecision check(String password) {
//        Registration requires a password.
        if (password == null || password.isBlank()) {
            throw new IllegalArgumentException("Password is required.");
        }

        String hash = sha1(password);
        String prefix = hash.substring(0, 5);
        String suffix = hash.substring(5);

        String response;

        try {
            response = restClient.get()
                    .uri(prefix)
                    .retrieve()
//                    Treat every non-200 response as an unavailable check.
                    .onStatus(
                            status -> status.value() != 200,
                            (request, result) -> {
                                throw new PasswordCheckUnavailableException();
                            }
                    )
                    .body(String.class);

        } catch (RestClientException exception) {
//            Includes connection failures and response-reading failures.
            throw new PasswordCheckUnavailableException(exception);
        }

        if (response == null || response.isBlank()) {
            throw new PasswordCheckUnavailableException();
        }

        boolean compromised = false;

        for (String line: response.lines().toList()) {
//            Expected format: 35 hexadecimal characters followed by a count.
            if (!line.matches("[A-Fa-f0-9]{35}:[0-9]+")) {
                throw new PasswordCheckUnavailableException();
            }

            String returnedSuffix = line.substring(0, 35);
            BigInteger count = new BigInteger(line.substring(36));

            if (returnedSuffix.equalsIgnoreCase(suffix)
                && count.signum() > 0) {
                compromised = true;
            }
        }

        return new CompromisedPasswordDecision(compromised);
    }

    private String sha1(String password) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-1");

            return HexFormat.of()
                    .withUpperCase()
                    .formatHex(
                            digest.digest(
                                    password.getBytes(StandardCharsets.UTF_8)
                            )
                    );
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException(
                    "Required SHA-1 algorithm is unavailable.",
                    exception
            );
        }
    }
}

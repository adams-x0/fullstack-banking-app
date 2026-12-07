package com.bankingApp.banking_app.config;

import com.bankingApp.banking_app.security.PwnedPasswordChecker;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.http.client.reactive.JdkHttpClientResourceFactory;
import org.springframework.security.authentication.password.CompromisedPasswordChecker;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.security.web.authentication.password.HaveIBeenPwnedRestApiPasswordChecker;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.time.Duration;

//A bean definition is simply Spring's instruction for:

//        "Create this object and manage it for me."

//When Spring starts, it builds an Application Context (a container that stores objects). Every object Spring manages is called a bean.

@Configuration // This class contains bean definitions.
public class PasswordConfig {
    // Register one encoder for registration and login to share.
    @Bean
    public PasswordEncoder passwordEncoder() {
        return Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    }

    @Bean
    public CompromisedPasswordChecker compromisedPasswordChecker() {
        HttpClient httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(3))
                .build();

        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);

        requestFactory.setReadTimeout(Duration.ofSeconds(5));

        RestClient restClient = RestClient.builder()
                .baseUrl("https://api.pwnedpasswords.com/range/")
                .requestFactory(requestFactory)
                .build();

        return new PwnedPasswordChecker(restClient);
    }
}

//PasswordConfig is a Spring configuration class that registers a singleton PasswordEncoder bean. The application uses Spring Security's Pbkdf2PasswordEncoder to hash passwords during registration and verify them during login. Defining it as a bean ensures the same encoder configuration is used consistently throughout the application.

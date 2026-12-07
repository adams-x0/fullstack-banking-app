package com.bankingApp.banking_app.repository.entity;



import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.Set;


// JPA requires a no-args constructor; avoid @ToString on entities with relationships to prevent recursion issues.
@Entity
@Getter
@Setter
@NoArgsConstructor
@Table(name = "accounts")
public class AccountEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "account_id")
    private Long accountId;

    @Column(name = "account_type", nullable = false, length = 10)
    private String accountType = "INDIVIDUAL";


    // Use BigDecimal.ZERO for a standard zero value; use scale 2 only when currency precision (0.00) matters. Or BigDecimal.ZERO.setScale(2)
    @Column(name = "balance", nullable = false, precision = 15, scale = 2)
    private BigDecimal balance = new BigDecimal("0.00");

    @Column(name = "status", nullable = false, length = 10)
    private String status = "PENDING";

    // Many applications can be submitted by the same user.
    // User who applied for the account
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "applied_by", nullable = false)
    private BankUserEntity appliedBy;

    @Column(name = "applied_at", nullable = false,  updatable = false)
    private OffsetDateTime appliedAt;

    // The reviewer is absent while the application is pending.
    // Employee who reviewed the application
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by")
    private BankUserEntity reviewedBy;

    @Column(name = "reviewed_at")
    private OffsetDateTime reviewedAt;

    // User who cancelled the application
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cancelled_by")
    private BankUserEntity cancelledBy;

    @Column(name = "cancelled_at")
    private OffsetDateTime cancelledAt;

    // Ownership records for this account, including owner status and invitation details.
    // One account can have multiple ownership records.
    // Their status distinguishes accepted owners from pending invitees.
    @OneToMany(mappedBy = "account", fetch = FetchType.LAZY)
    private Set<AccountOwnerEntity> ownerships = new HashSet<>();

    public AccountEntity(
            String accountType,
            BankUserEntity appliedBy
    ) {
        this.accountType = accountType;
        this.appliedBy = appliedBy;
    }

    @PrePersist
    void initializeAppliedAt() {
        if (appliedAt == null) {
            appliedAt = OffsetDateTime.now(ZoneOffset.UTC);
        }
    }

}
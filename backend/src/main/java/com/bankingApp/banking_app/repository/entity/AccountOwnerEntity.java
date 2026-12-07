package com.bankingApp.banking_app.repository.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

@Entity
@Table(name = "account_owners")
@Getter
@Setter
@NoArgsConstructor
public class AccountOwnerEntity {

    @EmbeddedId
    private AccountOwnerId id = new AccountOwnerId();

//    Maps the account relationship to id.accountId.
    @MapsId("accountId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id", nullable = false)
    private AccountEntity account;


    //    Maps the user relationship to id.userId.
    @MapsId("userId")
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private BankUserEntity user;

    // New ownership records start as INVITED until the user accepts ownership.
    @Column(name = "ownership_status", nullable = false, length = 10)
    private String ownershipStatus = "INVITED";

    @Column(name = "invited_at", nullable = false, updatable = false)
    private OffsetDateTime invitedAt;

    @Column(name = "responded_at")
    private OffsetDateTime respondedAt;

    public AccountOwnerEntity(
            AccountEntity account,
            BankUserEntity user,
            String ownershipStatus,
            OffsetDateTime invitedAt,
            OffsetDateTime respondedAt
    ){
        this.account = account;
        this.user = user;
        this.ownershipStatus = ownershipStatus;
        this.invitedAt = invitedAt;
        this.respondedAt = respondedAt;
    }

    @PrePersist
    void initializeInvitedAt(){
        if (invitedAt == null){
            invitedAt = OffsetDateTime.now(ZoneOffset.UTC);
        }
    }
}

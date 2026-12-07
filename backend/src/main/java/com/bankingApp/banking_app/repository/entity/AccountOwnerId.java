package com.bankingApp.banking_app.repository.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.*;

import java.io.Serializable;

@Embeddable
// This class can be embedded into an entity, typically as a composite key.
@Getter
@Setter
@NoArgsConstructor
// Generates a no-argument constructor required by JPA.
@AllArgsConstructor
@EqualsAndHashCode
// Generates equals() and hashCode() based on all fields.
// Important because JPA uses these for composite key comparisons.
public class AccountOwnerId implements Serializable {
    private static final long serialVersionUID = 1L;

    @Column(name = "account_id")
    private Long accountId;

    @Column(name = "user_id")
    private Long userId;
}
// Composite primary key for AccountOwnerEntity, combining account and user IDs.
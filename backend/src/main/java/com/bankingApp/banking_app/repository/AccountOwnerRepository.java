package com.bankingApp.banking_app.repository;

import com.bankingApp.banking_app.repository.entity.AccountEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerEntity;
import com.bankingApp.banking_app.repository.entity.AccountOwnerId;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface AccountOwnerRepository
        extends JpaRepository<AccountOwnerEntity, AccountOwnerId> {

//    Return actionable invitations belonging to this customer.
//    Fetch account/applicant details needed for the response together.
    @Query("""
            select ownership
            from AccountOwnerEntity ownership
            join fetch ownership.account account
            join fetch account.appliedBy applicant
            where ownership.user.userId = :userId
                and ownership.ownershipStatus = 'INVITED'
                and account.accountType = 'JOINT'
                and account.status = 'PENDING'
            order by ownership.invitedAt, account.accountId
            """)
    List<AccountOwnerEntity> findPendingInvitations(
            @Param("userId") Long userId
    );

//    Select and lock only this customer's ownership record.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select ownership
            from AccountOwnerEntity ownership
            where ownership.id = :id
            """)
    Optional<AccountOwnerEntity> findByIdForUpdate(
            @Param("id") AccountOwnerId id
    );

//    Return only accounts where this customer has accepted ownership.
//    Fetch the relationships used by AccountResponseDTO.
    @Query("""
            select account
            from AccountOwnerEntity  ownership
            join ownership.account account
            join fetch account.appliedBy
            left join fetch account.reviewedBy
            where ownership.user.userId = :userId
                and ownership.ownershipStatus = 'ACCEPTED'
            order by account.accountId
            """)
    List<AccountEntity> findAccountsByAcceptedOwner(
            @Param("userId") Long userId
    );

    boolean existsByIdAndOwnershipStatus(
            AccountOwnerId id,
            String ownershipStatus
    );

}
// Repository providing CRUD operations for account-owner relationships using a composite key.

// Finds pending joint-account invitations for a given user.
// Returns only ownership rows where the user is INVITED to a JOINT account
// that is still PENDING, oldest invitation first.
// Uses join fetch to load the account and its applicant in the same query,
// avoiding extra database calls (N+1) when building the response.
package com.bankingApp.banking_app.repository;


import com.bankingApp.banking_app.repository.entity.AccountEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

import java.util.List;

public interface AccountRepository
        extends JpaRepository<AccountEntity, Long> {

    //    get Account given account ID
    Optional<AccountEntity> findByAccountId(Long accountId);

//    Lock the account until the surrounding transaction finishes.

//    Tells JPA how to lock the row it loads.
//
//    Pessimistic means "assume a conflict will happen, so block others up front." (The alternative, optimistic locking, lets everyone proceed and detects conflicts at the end.)
//    WRITE means an exclusive lock: others can't update the row, and can't take their own write lock on it either.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select account
            from AccountEntity account
            where account.accountId = :accountId
            """)
    Optional<AccountEntity> findByIdForUpdate(
            @Param("accountId") Long accountId
    );

    // Query accounts directly: no ownership or status restriction.
// Fetch the relationships used when building AccountResponseDTO.
    @Query("""
        select account
        from AccountEntity account
        join fetch account.appliedBy
        left join fetch account.reviewedBy
        order by account.accountId
        """)
    List<AccountEntity> findAllForAdminView();

    @Query("""
        select account
        from AccountEntity account
        join fetch account.appliedBy
        left join fetch account.reviewedBy
        where account.accountId = :accountId
        """)
    Optional<AccountEntity> findForAdminViewById(
            @Param("accountId") Long accountId
    );

//    These queries include pending, approved, denied, and cancelled accounts—even accounts without ownership records.
}
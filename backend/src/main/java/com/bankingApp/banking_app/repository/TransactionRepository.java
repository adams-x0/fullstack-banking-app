package com.bankingApp.banking_app.repository;

import com.bankingApp.banking_app.repository.entity.BankTransactionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TransactionRepository
        extends JpaRepository<BankTransactionEntity, Long> {
}
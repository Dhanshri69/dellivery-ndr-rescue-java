package com.dellivery.ndr.repository;

import com.dellivery.ndr.entity.Customer;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CustomerRepository extends JpaRepository<Customer, String> {
    Optional<Customer> findFirstByPhone(String phone);
}

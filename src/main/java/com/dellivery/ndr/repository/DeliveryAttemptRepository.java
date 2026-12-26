package com.dellivery.ndr.repository;

import com.dellivery.ndr.entity.DeliveryAttempt;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DeliveryAttemptRepository extends JpaRepository<DeliveryAttempt, String> {
    List<DeliveryAttempt> findByOrderIdOrderByAttemptNumberDesc(String orderId);
    long countByOrderId(String orderId);
}

package com.dellivery.ndr.repository;

import com.dellivery.ndr.entity.OrderEntity;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface OrderRepository extends JpaRepository<OrderEntity, String> {
    Optional<OrderEntity> findByAwbNumber(String awbNumber);
    long countByIsDemoTrue();

    @Query("SELECT o FROM OrderEntity o JOIN FETCH o.customer ORDER BY o.updatedAt DESC")
    List<OrderEntity> findAllWithCustomerOrderByUpdatedAtDesc();
}

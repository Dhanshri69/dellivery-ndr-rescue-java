package com.dellivery.ndr.repository;

import com.dellivery.ndr.entity.AgentAction;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AgentActionRepository extends JpaRepository<AgentAction, String> {
    List<AgentAction> findByOrderIdOrderByCreatedAtDesc(String orderId);

    @Query("SELECT a FROM AgentAction a JOIN FETCH a.order o JOIN FETCH o.customer c WHERE a.order.id = :orderId ORDER BY a.createdAt DESC")
    List<AgentAction> findDetailedByOrderId(@Param("orderId") String orderId, Pageable pageable);

    @Query("SELECT a FROM AgentAction a JOIN FETCH a.order o JOIN FETCH o.customer c ORDER BY a.createdAt DESC")
    List<AgentAction> findRecentDetailed(Pageable pageable);

    List<AgentAction> findAllByOrderByCreatedAtDesc(Pageable pageable);
}

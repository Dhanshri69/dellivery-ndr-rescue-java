package com.dellivery.ndr.repository;

import com.dellivery.ndr.entity.Conversation;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ConversationRepository extends JpaRepository<Conversation, String> {
    Optional<Conversation> findByOrderId(String orderId);

    @Query("""
        SELECT cv FROM Conversation cv
        JOIN FETCH cv.order o
        JOIN FETCH cv.customer c
        JOIN FETCH cv.ndrCase n
        ORDER BY COALESCE(cv.lastMessageAt, cv.updatedAt) DESC
        """)
    List<Conversation> findAllDetailedOrderByLatest();
}

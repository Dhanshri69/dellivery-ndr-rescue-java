package com.dellivery.ndr.repository;

import com.dellivery.ndr.entity.Message;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MessageRepository extends JpaRepository<Message, String> {
    List<Message> findByOrderIdOrderByCreatedAtAsc(String orderId);
    long countByOrderId(String orderId);
    Optional<Message> findTopByConversationIdOrderByCreatedAtDesc(String conversationId);
}

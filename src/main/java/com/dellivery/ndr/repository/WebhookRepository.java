package com.dellivery.ndr.repository;

import com.dellivery.ndr.entity.WebhookEvent;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WebhookRepository extends JpaRepository<WebhookEvent, String> {
    Optional<WebhookEvent> findByIdempotencyKey(String idempotencyKey);
    List<WebhookEvent> findAllByOrderByCreatedAtDesc(Pageable pageable);
}

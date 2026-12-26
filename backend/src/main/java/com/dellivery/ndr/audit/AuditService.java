package com.dellivery.ndr.audit;

import com.dellivery.ndr.entity.AuditLog;
import com.dellivery.ndr.repository.AuditLogRepository;
import com.dellivery.ndr.util.JsonUtils;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditService {

    private final AuditLogRepository auditLogRepository;
    private final JsonUtils jsonUtils;

    public AuditService(AuditLogRepository auditLogRepository, JsonUtils jsonUtils) {
        this.auditLogRepository = auditLogRepository;
        this.jsonUtils = jsonUtils;
    }

    @Transactional
    public void writeAuditLog(
        String entityType,
        String entityId,
        String orderId,
        String actor,
        String action,
        Map<String, Object> details
    ) {
        AuditLog entry = new AuditLog();
        entry.setId("aud-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
        entry.setEntityType(entityType);
        entry.setEntityId(entityId);
        entry.setOrderId(orderId);
        entry.setActor(actor != null ? actor : "system");
        entry.setAction(action);
        entry.setDetailsJson(details != null ? jsonUtils.toJson(details) : null);
        entry.setCreatedAt(Instant.now());
        auditLogRepository.save(entry);
    }
}

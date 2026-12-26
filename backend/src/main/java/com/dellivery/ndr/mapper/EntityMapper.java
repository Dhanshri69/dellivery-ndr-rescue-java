package com.dellivery.ndr.mapper;

import com.dellivery.ndr.entity.AgentAction;
import com.dellivery.ndr.entity.AuditLog;
import com.dellivery.ndr.entity.Conversation;
import com.dellivery.ndr.entity.Customer;
import com.dellivery.ndr.entity.DeliveryAttempt;
import com.dellivery.ndr.entity.IntegrationEntity;
import com.dellivery.ndr.entity.Message;
import com.dellivery.ndr.entity.NdrCase;
import com.dellivery.ndr.entity.OrderEntity;
import com.dellivery.ndr.entity.WebhookEvent;
import com.dellivery.ndr.util.JsonUtils;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class EntityMapper {

    private final JsonUtils jsonUtils;

    public EntityMapper(JsonUtils jsonUtils) {
        this.jsonUtils = jsonUtils;
    }

    public Map<String, Object> toNdrCaseMap(NdrCase n, Long messageCount) {
        OrderEntity o = n.getOrder();
        Customer c = n.getCustomer();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", n.getId());
        m.put("order_id", o.getId());
        m.put("customer_id", c.getId());
        m.put("reason", n.getReason());
        m.put("raw_reason", n.getRawReason());
        m.put("status", n.getStatus());
        m.put("ai_stage", n.getAiStage());
        m.put("detected_language", n.getDetectedLanguage());
        m.put("last_intent", n.getLastIntent());
        m.put("confidence", n.getConfidence());
        m.put("recovery_action", n.getRecoveryAction());
        m.put("recommendation", n.getRecommendation());
        m.put("customer_last_reply", n.getCustomerLastReply());
        m.put("pending_action", n.getPendingAction());
        m.put("pending_payload", n.getPendingPayload());
        m.put("escalation_reason", n.getEscalationReason());
        m.put("priority", n.getPriority());
        m.put("rto_cost_estimate", n.getRtoCostEstimate());
        m.put("recovered_at", n.getRecoveredAt() != null ? n.getRecoveredAt().toString() : null);
        m.put("is_demo", n.isDemo() ? 1 : 0);
        m.put("created_at", n.getCreatedAt().toString());
        m.put("updated_at", n.getUpdatedAt().toString());

        m.put("awb_number", o.getAwbNumber());
        m.put("brand_name", o.getBrandName());
        m.put("product_name", o.getProductName());
        m.put("cod_amount", o.getCodAmount());
        m.put("payment_mode", o.getPaymentMode());
        m.put("shipping_address", o.getShippingAddress());
        m.put("city", o.getCity());
        m.put("state", o.getState());
        m.put("pincode", o.getPincode());
        m.put("courier_partner", o.getCourierPartner());
        m.put("tms_status", o.getTmsStatus());
        m.put("scheduled_date", o.getScheduledDate());
        m.put("attempt_count", o.getAttemptCount());

        m.put("customer_name", c.getName());
        m.put("customer_phone", c.getPhone());
        m.put("customer_email", c.getEmail());
        m.put("preferred_language", c.getPreferredLanguage());
        if (messageCount != null) {
            m.put("message_count", messageCount);
        }
        return m;
    }

    public Map<String, Object> toOrderMap(OrderEntity o, NdrCase ndrCase) {
        Customer c = o.getCustomer();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", o.getId());
        m.put("awb_number", o.getAwbNumber());
        m.put("customer_id", c.getId());
        m.put("brand_name", o.getBrandName());
        m.put("product_name", o.getProductName());
        m.put("payment_mode", o.getPaymentMode());
        m.put("cod_amount", o.getCodAmount());
        m.put("shipping_address", o.getShippingAddress());
        m.put("city", o.getCity());
        m.put("state", o.getState());
        m.put("pincode", o.getPincode());
        m.put("courier_partner", o.getCourierPartner());
        m.put("tms_status", o.getTmsStatus());
        m.put("scheduled_date", o.getScheduledDate());
        m.put("attempt_count", o.getAttemptCount());
        m.put("is_demo", o.isDemo() ? 1 : 0);
        m.put("created_at", o.getCreatedAt().toString());
        m.put("updated_at", o.getUpdatedAt().toString());

        m.put("customer_name", c.getName());
        m.put("customer_phone", c.getPhone());
        m.put("customer_email", c.getEmail());
        m.put("preferred_language", c.getPreferredLanguage());
        if (ndrCase != null) {
            m.put("ndr_case_id", ndrCase.getId());
            m.put("ndr_status", ndrCase.getStatus());
            m.put("ndr_reason", ndrCase.getReason());
        }
        return m;
    }

    public Map<String, Object> toRawNdrCaseMap(NdrCase n) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", n.getId());
        m.put("order_id", n.getOrder().getId());
        m.put("customer_id", n.getCustomer().getId());
        m.put("reason", n.getReason());
        m.put("raw_reason", n.getRawReason());
        m.put("status", n.getStatus());
        m.put("ai_stage", n.getAiStage());
        m.put("detected_language", n.getDetectedLanguage());
        m.put("last_intent", n.getLastIntent());
        m.put("confidence", n.getConfidence());
        m.put("recovery_action", n.getRecoveryAction());
        m.put("recommendation", n.getRecommendation());
        m.put("customer_last_reply", n.getCustomerLastReply());
        m.put("pending_action", n.getPendingAction());
        m.put("escalation_reason", n.getEscalationReason());
        m.put("priority", n.getPriority());
        m.put("rto_cost_estimate", n.getRtoCostEstimate());
        m.put("recovered_at", n.getRecoveredAt() != null ? n.getRecoveredAt().toString() : null);
        m.put("is_demo", n.isDemo() ? 1 : 0);
        m.put("created_at", n.getCreatedAt().toString());
        m.put("updated_at", n.getUpdatedAt().toString());
        return m;
    }

    public Map<String, Object> toConversationSummaryMap(Conversation cv, String lastMessage) {
        OrderEntity o = cv.getOrder();
        Customer c = cv.getCustomer();
        NdrCase n = cv.getNdrCase();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", cv.getId());
        m.put("ndr_case_id", n.getId());
        m.put("order_id", o.getId());
        m.put("customer_id", c.getId());
        m.put("language", cv.getLanguage());
        m.put("state", cv.getState());
        m.put("unread_count", cv.getUnreadCount());
        m.put("last_message_at", cv.getLastMessageAt() != null ? cv.getLastMessageAt().toString() : null);
        m.put("created_at", cv.getCreatedAt().toString());
        m.put("updated_at", cv.getUpdatedAt().toString());

        m.put("brand_name", o.getBrandName());
        m.put("product_name", o.getProductName());
        m.put("cod_amount", o.getCodAmount());
        m.put("tms_status", o.getTmsStatus());
        m.put("scheduled_date", o.getScheduledDate());
        m.put("customer_name", c.getName());
        m.put("customer_phone", c.getPhone());
        m.put("ndr_status", n.getStatus());
        m.put("ndr_reason", n.getReason());
        m.put("ai_stage", n.getAiStage());
        m.put("pending_action", n.getPendingAction());
        m.put("last_message", lastMessage);
        return m;
    }

    public Map<String, Object> toMessageMap(Message msg) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", msg.getId());
        m.put("conversation_id", msg.getConversation().getId());
        m.put("order_id", msg.getOrder().getId());
        m.put("sender", msg.getSender());
        m.put("body", msg.getBody());
        m.put("language", msg.getLanguage());
        m.put("intent", msg.getIntent());
        m.put("metadata_json", msg.getMetadataJson());
        m.put("created_at", msg.getCreatedAt().toString());
        return m;
    }

    public Map<String, Object> toAgentActionMap(AgentAction a, boolean includeOrderInfo) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("ndr_case_id", a.getNdrCase().getId());
        m.put("order_id", a.getOrder().getId());
        m.put("tool_name", a.getToolName());
        m.put("input_json", a.getInputJson());
        m.put("output_json", a.getOutputJson());
        m.put("status", a.getStatus());
        m.put("duration_ms", a.getDurationMs());
        m.put("provider", a.getProvider());
        m.put("created_at", a.getCreatedAt().toString());
        if (includeOrderInfo) {
            m.put("brand_name", a.getOrder().getBrandName());
            m.put("customer_name", a.getOrder().getCustomer().getName());
        }
        return m;
    }

    public Map<String, Object> toDeliveryAttemptMap(DeliveryAttempt att) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", att.getId());
        m.put("order_id", att.getOrder().getId());
        m.put("attempt_number", att.getAttemptNumber());
        m.put("attempted_at", att.getAttemptedAt().toString());
        m.put("hub_name", att.getHubName());
        m.put("rider_name", att.getRiderName());
        m.put("outcome", att.getOutcome());
        m.put("reason", att.getReason());
        m.put("notes", att.getNotes());
        return m;
    }

    public Map<String, Object> toAuditLogMap(AuditLog log) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", log.getId());
        m.put("entity_type", log.getEntityType());
        m.put("entity_id", log.getEntityId());
        m.put("order_id", log.getOrderId());
        m.put("actor", log.getActor());
        m.put("action", log.getAction());
        m.put("details_json", log.getDetailsJson());
        m.put("created_at", log.getCreatedAt().toString());
        return m;
    }

    public Map<String, Object> toIntegrationMap(IntegrationEntity item) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", item.getId());
        m.put("name", item.getName());
        m.put("type", item.getType());
        m.put("status", item.getStatus());
        m.put("endpoint_url", item.getEndpointUrl());
        m.put("config_json", item.getConfigJson());
        m.put("config", jsonUtils.toMap(item.getConfigJson()));
        m.put("last_sync_at", item.getLastSyncAt() != null ? item.getLastSyncAt().toString() : null);
        m.put("updated_at", item.getUpdatedAt().toString());
        return m;
    }

    public Map<String, Object> toWebhookMap(WebhookEvent wh) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", wh.getId());
        m.put("idempotency_key", wh.getIdempotencyKey());
        m.put("event_type", wh.getEventType());
        m.put("order_id", wh.getOrderId());
        m.put("status", wh.getStatus());
        m.put("created_at", wh.getCreatedAt().toString());
        return m;
    }
}

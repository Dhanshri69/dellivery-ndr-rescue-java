package com.dellivery.ndr.ai;

import com.dellivery.ndr.audit.AuditService;
import com.dellivery.ndr.dto.ToolResult;
import com.dellivery.ndr.entity.AgentAction;
import com.dellivery.ndr.entity.Conversation;
import com.dellivery.ndr.entity.Customer;
import com.dellivery.ndr.entity.Message;
import com.dellivery.ndr.entity.NdrCase;
import com.dellivery.ndr.entity.OrderEntity;
import com.dellivery.ndr.repository.AgentActionRepository;
import com.dellivery.ndr.repository.ConversationRepository;
import com.dellivery.ndr.repository.MessageRepository;
import com.dellivery.ndr.repository.NdrCaseRepository;
import com.dellivery.ndr.repository.OrderRepository;
import com.dellivery.ndr.tms.TmsService;
import com.dellivery.ndr.util.JsonUtils;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Implements all 8 validated backend AI recovery tools:
 * 1. get_order_details
 * 2. classify_ndr_reason
 * 3. send_customer_message
 * 4. update_delivery_address
 * 5. reschedule_delivery
 * 6. confirm_delivery
 * 7. cancel_order (explicit customer confirmation gate!)
 * 8. escalate_to_human
 */
@Service
public class AgentToolExecutor {

    private static final Pattern ISO_DATE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");

    private final OrderRepository orderRepository;
    private final NdrCaseRepository ndrCaseRepository;
    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final AgentActionRepository agentActionRepository;
    private final TmsService tmsService;
    private final AuditService auditService;
    private final JsonUtils jsonUtils;

    public AgentToolExecutor(
        OrderRepository orderRepository,
        NdrCaseRepository ndrCaseRepository,
        ConversationRepository conversationRepository,
        MessageRepository messageRepository,
        AgentActionRepository agentActionRepository,
        TmsService tmsService,
        AuditService auditService,
        JsonUtils jsonUtils
    ) {
        this.orderRepository = orderRepository;
        this.ndrCaseRepository = ndrCaseRepository;
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.agentActionRepository = agentActionRepository;
        this.tmsService = tmsService;
        this.auditService = auditService;
        this.jsonUtils = jsonUtils;
    }

    @Transactional
    public ToolResult getOrderDetails(String orderId, String provider) {
        long start = System.currentTimeMillis();
        Instant now = Instant.now();
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId).orElse(null);
        if (ndr == null) {
            return ToolResult.fail("get_order_details", orderId, "Order " + orderId + " not found.", "ORDER_NOT_FOUND", now.toString());
        }
        OrderEntity order = ndr.getOrder();
        Customer customer = ndr.getCustomer();
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("orderId", order.getId());
        data.put("awb", order.getAwbNumber());
        data.put("brand", order.getBrandName());
        data.put("product", order.getProductName());
        data.put("codAmount", order.getCodAmount());
        data.put("paymentMode", order.getPaymentMode());
        data.put("tmsStatus", order.getTmsStatus());
        data.put("customerName", customer.getName());
        data.put("customerPhone", customer.getPhone());
        data.put("preferredLanguage", customer.getPreferredLanguage());
        data.put("address", order.getShippingAddress());
        data.put("city", order.getCity());
        data.put("pincode", order.getPincode());
        data.put("ndrStatus", ndr.getStatus());
        data.put("ndrReason", ndr.getReason());

        ToolResult result = ToolResult.ok("get_order_details", order.getId(),
            "Validated order " + order.getId() + " for " + customer.getName() + " (" + order.getBrandName() + ").",
            data, now.toString());
        logAction(ndr, order, "get_order_details", Map.of("orderId", orderId), result, System.currentTimeMillis() - start, provider, now);
        return result;
    }

    @Transactional
    public ToolResult classifyNdrReason(String orderId, String provider) {
        long start = System.currentTimeMillis();
        Instant now = Instant.now();
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId).orElse(null);
        if (ndr == null) {
            return ToolResult.fail("classify_ndr_reason", orderId, "Order " + orderId + " not found.", "ORDER_NOT_FOUND", now.toString());
        }
        OrderEntity order = ndr.getOrder();
        String reason = tmsService.normalizeNdrReason(ndr.getRawReason() != null ? ndr.getRawReason() : ndr.getReason());
        String priority = ("did_not_place_order".equals(reason) || "refused_delivery".equals(reason)
            || "wrong_address".equals(reason)
            || order.getCodAmount().compareTo(BigDecimal.valueOf(1500)) >= 0) ? "high" : "medium";

        ndr.setReason(reason);
        ndr.setPriority(priority);
        ndr.setAiStage("classified");
        ndr.setConfidence(0.92);
        ndr.setUpdatedAt(now);
        ndrCaseRepository.save(ndr);

        ToolResult result = ToolResult.ok("classify_ndr_reason", order.getId(),
            "Classified NDR reason as \"" + reason + "\" (priority: " + priority + ").",
            Map.of("reason", reason, "priority", priority), now.toString());
        logAction(ndr, order, "classify_ndr_reason", Map.of("orderId", orderId, "rawReason", ndr.getRawReason()), result, System.currentTimeMillis() - start, provider, now);
        return result;
    }

    @Transactional
    public ToolResult sendCustomerMessage(String orderId, String message, String language, String intent, String provider) {
        long start = System.currentTimeMillis();
        Instant now = Instant.now();
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId).orElse(null);
        if (ndr == null) {
            return ToolResult.fail("send_customer_message", orderId, "Order " + orderId + " not found.", "ORDER_NOT_FOUND", now.toString());
        }
        String trimmed = message == null ? "" : message.trim();
        if (trimmed.isEmpty()) {
            return ToolResult.fail("send_customer_message", orderId, "Message body cannot be empty.", "EMPTY_MESSAGE", now.toString());
        }

        OrderEntity order = ndr.getOrder();
        Conversation conv = ensureConversation(ndr, now);
        String lang = (language != null && !language.isBlank()) ? language : ndr.getDetectedLanguage();

        Message msg = new Message();
        msg.setId("msg-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
        msg.setConversation(conv);
        msg.setOrder(order);
        msg.setSender("ai");
        msg.setBody(trimmed);
        msg.setLanguage(lang);
        msg.setIntent(intent);
        msg.setMetadataJson(jsonUtils.toJson(Map.of("provider", provider != null ? provider : "fallback")));
        msg.setCreatedAt(now);
        messageRepository.save(msg);

        conv.setLanguage(lang);
        conv.setLastMessageAt(now);
        conv.setUpdatedAt(now);
        conversationRepository.save(conv);
        tmsService.touchIntegration("int-whatsapp-bridge", now);

        ToolResult result = ToolResult.ok("send_customer_message", order.getId(),
            "Delivered AI message to customer chat (" + lang.toUpperCase() + ").",
            Map.of("messageId", msg.getId(), "conversationId", conv.getId()), now.toString());
        Map<String, Object> input = new LinkedHashMap<>();
        input.put("orderId", order.getId());
        input.put("language", lang);
        input.put("preview", trimmed.length() > 120 ? trimmed.substring(0, 120) : trimmed);
        logAction(ndr, order, "send_customer_message", input, result, System.currentTimeMillis() - start, provider, now);
        return result;
    }

    @Transactional
    public ToolResult updateDeliveryAddress(String orderId, String address, String provider) {
        long start = System.currentTimeMillis();
        Instant now = Instant.now();
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId).orElse(null);
        if (ndr == null) {
            return ToolResult.fail("update_delivery_address", orderId, "Order " + orderId + " not found.", "ORDER_NOT_FOUND", now.toString());
        }
        OrderEntity order = ndr.getOrder();
        String clean = address == null ? "" : address.trim();
        if (clean.length() < 10) {
            ToolResult err = ToolResult.fail("update_delivery_address", order.getId(),
                "Address is too short. Please provide street, landmark, and area (at least 10 characters).",
                "INVALID_ADDRESS", now.toString());
            logAction(ndr, order, "update_delivery_address", Map.of("orderId", order.getId(), "address", clean), err, System.currentTimeMillis() - start, provider, now);
            return err;
        }

        String prevAddress = order.getShippingAddress();
        order.setShippingAddress(clean);
        order.setUpdatedAt(now);
        orderRepository.save(order);

        OrderEntity updated = tmsService.updateTmsOrderStatus(order.getId(), "ADDRESS_UPDATED", "ai_agent",
            Map.of("previousAddress", prevAddress, "newAddress", clean));

        ndr.setStatus("recovered");
        ndr.setAiStage("completed");
        ndr.setRecoveryAction("update_delivery_address");
        ndr.setPendingAction(null);
        ndr.setPendingPayload(null);
        ndr.setRecoveredAt(now);
        ndr.setUpdatedAt(now);
        ndr.setRecommendation("Address updated and synced to TMS: " + clean);
        ndrCaseRepository.save(ndr);

        updateConversationState(order.getId(), "resolved", now);
        auditService.writeAuditLog("ndr_case", ndr.getId(), order.getId(), "ai_agent", "ADDRESS_UPDATED_AND_RECOVERED",
            Map.of("previousAddress", prevAddress, "newAddress", clean, "tmsStatus", updated.getTmsStatus()));

        ToolResult result = ToolResult.ok("update_delivery_address", order.getId(),
            "Delivery address updated and TMS synced to " + updated.getTmsStatus() + ".",
            Map.of("previousAddress", prevAddress, "newAddress", clean, "tmsStatus", updated.getTmsStatus()), now.toString());
        logAction(ndr, order, "update_delivery_address", Map.of("orderId", order.getId(), "address", clean), result, System.currentTimeMillis() - start, provider, now);
        return result;
    }

    @Transactional
    public ToolResult rescheduleDelivery(String orderId, String date, String provider) {
        long start = System.currentTimeMillis();
        Instant now = Instant.now();
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId).orElse(null);
        if (ndr == null) {
            return ToolResult.fail("reschedule_delivery", orderId, "Order " + orderId + " not found.", "ORDER_NOT_FOUND", now.toString());
        }
        OrderEntity order = ndr.getOrder();
        String cleanDate = date == null ? "" : date.trim();
        if (!ISO_DATE.matcher(cleanDate).matches()) {
            ToolResult err = ToolResult.fail("reschedule_delivery", order.getId(),
                "Invalid reschedule date. Use YYYY-MM-DD format.", "INVALID_DATE", now.toString());
            logAction(ndr, order, "reschedule_delivery", Map.of("orderId", order.getId(), "date", cleanDate), err, System.currentTimeMillis() - start, provider, now);
            return err;
        }

        order.setScheduledDate(cleanDate);
        order.setUpdatedAt(now);
        orderRepository.save(order);

        OrderEntity updated = tmsService.updateTmsOrderStatus(order.getId(), "RESCHEDULED", "ai_agent",
            Map.of("scheduledDate", cleanDate));

        ndr.setStatus("recovered");
        ndr.setAiStage("completed");
        ndr.setRecoveryAction("reschedule_delivery");
        ndr.setPendingAction(null);
        ndr.setPendingPayload(null);
        ndr.setRecoveredAt(now);
        ndr.setUpdatedAt(now);
        ndr.setRecommendation("Re-attempt scheduled for " + cleanDate + " and synced to TMS.");
        ndrCaseRepository.save(ndr);

        updateConversationState(order.getId(), "resolved", now);
        auditService.writeAuditLog("ndr_case", ndr.getId(), order.getId(), "ai_agent", "DELIVERY_RESCHEDULED",
            Map.of("scheduledDate", cleanDate, "tmsStatus", updated.getTmsStatus()));

        ToolResult result = ToolResult.ok("reschedule_delivery", order.getId(),
            "Delivery rescheduled to " + cleanDate + " and TMS updated to " + updated.getTmsStatus() + ".",
            Map.of("scheduledDate", cleanDate, "tmsStatus", updated.getTmsStatus()), now.toString());
        logAction(ndr, order, "reschedule_delivery", Map.of("orderId", order.getId(), "date", cleanDate), result, System.currentTimeMillis() - start, provider, now);
        return result;
    }

    @Transactional
    public ToolResult confirmDelivery(String orderId, String provider) {
        long start = System.currentTimeMillis();
        Instant now = Instant.now();
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId).orElse(null);
        if (ndr == null) {
            return ToolResult.fail("confirm_delivery", orderId, "Order " + orderId + " not found.", "ORDER_NOT_FOUND", now.toString());
        }
        OrderEntity order = ndr.getOrder();
        OrderEntity updated = tmsService.updateTmsOrderStatus(order.getId(), "OUT_FOR_DELIVERY", "ai_agent",
            Map.of("confirmedByCustomer", true));

        ndr.setStatus("recovered");
        ndr.setAiStage("completed");
        ndr.setRecoveryAction("confirm_delivery");
        ndr.setPendingAction(null);
        ndr.setPendingPayload(null);
        ndr.setRecoveredAt(now);
        ndr.setUpdatedAt(now);
        ndr.setRecommendation("Customer explicitly confirmed order ownership & availability.");
        ndrCaseRepository.save(ndr);

        updateConversationState(order.getId(), "resolved", now);
        auditService.writeAuditLog("ndr_case", ndr.getId(), order.getId(), "ai_agent", "DELIVERY_CONFIRMED",
            Map.of("tmsStatus", updated.getTmsStatus()));

        ToolResult result = ToolResult.ok("confirm_delivery", order.getId(),
            "Order " + order.getId() + " confirmed by customer and pushed to TMS (" + updated.getTmsStatus() + ").",
            Map.of("tmsStatus", updated.getTmsStatus()), now.toString());
        logAction(ndr, order, "confirm_delivery", Map.of("orderId", order.getId()), result, System.currentTimeMillis() - start, provider, now);
        return result;
    }

    @Transactional
    public ToolResult cancelOrder(String orderId, boolean explicitlyConfirmed, String reason, String provider) {
        long start = System.currentTimeMillis();
        Instant now = Instant.now();
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId).orElse(null);
        if (ndr == null) {
            return ToolResult.fail("cancel_order", orderId, "Order " + orderId + " not found.", "ORDER_NOT_FOUND", now.toString());
        }
        OrderEntity order = ndr.getOrder();

        // CRITICAL SAFETY GATE: Cancellation NEVER happens without explicit customer confirmation!
        if (!explicitlyConfirmed) {
            ToolResult blocked = ToolResult.fail("cancel_order", order.getId(),
                "Cancellation blocked: explicit customer confirmation is required for this high-impact action.",
                "CONFIRMATION_REQUIRED", now.toString());
            logAction(ndr, order, "cancel_order", Map.of("orderId", order.getId(), "explicitlyConfirmed", false),
                blocked, System.currentTimeMillis() - start, provider, now);
            return blocked;
        }

        String safeReason = (reason != null && !reason.isBlank()) ? reason : "Customer explicitly confirmed cancellation";
        OrderEntity updated = tmsService.updateTmsOrderStatus(order.getId(), "CANCELLED", "ai_agent",
            Map.of("cancellationReason", safeReason, "explicitlyConfirmed", true));

        ndr.setStatus("cancelled");
        ndr.setAiStage("completed");
        ndr.setRecoveryAction("cancel_order");
        ndr.setPendingAction(null);
        ndr.setPendingPayload(null);
        ndr.setUpdatedAt(now);
        ndr.setRecommendation("Cancelled after explicit confirmation: " + safeReason);
        ndrCaseRepository.save(ndr);

        updateConversationState(order.getId(), "closed", now);
        auditService.writeAuditLog("ndr_case", ndr.getId(), order.getId(), "ai_agent", "ORDER_CANCELLED_CONFIRMED",
            Map.of("reason", safeReason, "tmsStatus", updated.getTmsStatus()));

        ToolResult result = ToolResult.ok("cancel_order", order.getId(),
            "Order " + order.getId() + " cancelled after explicit customer confirmation; TMS set to CANCELLED.",
            Map.of("tmsStatus", updated.getTmsStatus(), "reason", safeReason), now.toString());
        logAction(ndr, order, "cancel_order",
            Map.of("orderId", order.getId(), "explicitlyConfirmed", true, "reason", safeReason),
            result, System.currentTimeMillis() - start, provider, now);
        return result;
    }

    @Transactional
    public ToolResult escalateToHuman(String orderId, String reason, String provider) {
        long start = System.currentTimeMillis();
        Instant now = Instant.now();
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId).orElse(null);
        if (ndr == null) {
            return ToolResult.fail("escalate_to_human", orderId, "Order " + orderId + " not found.", "ORDER_NOT_FOUND", now.toString());
        }
        OrderEntity order = ndr.getOrder();
        String safeReason = (reason != null && !reason.isBlank()) ? reason : "Unresolved by AI agent";
        OrderEntity updated = tmsService.updateTmsOrderStatus(order.getId(), "HOLD_FOR_OPERATOR", "ai_agent",
            Map.of("escalationReason", safeReason));

        ndr.setStatus("escalated");
        ndr.setAiStage("escalated");
        ndr.setRecoveryAction("escalate_to_human");
        ndr.setEscalationReason(safeReason);
        ndr.setPendingAction(null);
        ndr.setPendingPayload(null);
        ndr.setUpdatedAt(now);
        ndr.setRecommendation("Escalated to human operator queue. Review conversation history before dispatch.");
        ndrCaseRepository.save(ndr);

        updateConversationState(order.getId(), "escalated", now);
        auditService.writeAuditLog("ndr_case", ndr.getId(), order.getId(), "ai_agent", "CASE_ESCALATED_TO_HUMAN",
            Map.of("reason", safeReason, "tmsStatus", updated.getTmsStatus()));

        ToolResult result = ToolResult.ok("escalate_to_human", order.getId(),
            "Case escalated to human operator; TMS status set to " + updated.getTmsStatus() + ".",
            Map.of("tmsStatus", updated.getTmsStatus(), "escalationReason", safeReason), now.toString());
        logAction(ndr, order, "escalate_to_human", Map.of("orderId", order.getId(), "reason", safeReason),
            result, System.currentTimeMillis() - start, provider, now);
        return result;
    }

    public Conversation ensureConversation(NdrCase ndr, Instant now) {
        return conversationRepository.findByOrderId(ndr.getOrder().getId()).orElseGet(() -> {
            Conversation cv = new Conversation();
            cv.setId("conv-" + ndr.getOrder().getId());
            cv.setNdrCase(ndr);
            cv.setOrder(ndr.getOrder());
            cv.setCustomer(ndr.getCustomer());
            cv.setLanguage(ndr.getDetectedLanguage());
            cv.setState("open");
            cv.setUnreadCount(0);
            cv.setCreatedAt(now);
            cv.setUpdatedAt(now);
            return conversationRepository.save(cv);
        });
    }

    private void updateConversationState(String orderId, String state, Instant now) {
        conversationRepository.findByOrderId(orderId).ifPresent(cv -> {
            cv.setState(state);
            cv.setUpdatedAt(now);
            conversationRepository.save(cv);
        });
    }

    private void logAction(
        NdrCase ndr,
        OrderEntity order,
        String toolName,
        Map<String, Object> input,
        ToolResult output,
        long durationMs,
        String provider,
        Instant now
    ) {
        AgentAction action = new AgentAction();
        action.setId("act-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
        action.setNdrCase(ndr);
        action.setOrder(order);
        action.setToolName(toolName);
        action.setInputJson(jsonUtils.toJson(input));
        action.setOutputJson(jsonUtils.toJson(output));
        action.setStatus(output.success() ? "success" : "failed");
        action.setDurationMs(Math.max(0L, durationMs));
        action.setProvider(provider != null ? provider : "fallback");
        action.setCreatedAt(now);
        agentActionRepository.save(action);
    }
}

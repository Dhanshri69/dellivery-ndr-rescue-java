package com.dellivery.ndr.tms;

import com.dellivery.ndr.audit.AuditService;
import com.dellivery.ndr.dto.NdrWebhookRequest;
import com.dellivery.ndr.entity.Conversation;
import com.dellivery.ndr.entity.Customer;
import com.dellivery.ndr.entity.DeliveryAttempt;
import com.dellivery.ndr.entity.IntegrationEntity;
import com.dellivery.ndr.entity.NdrCase;
import com.dellivery.ndr.entity.OrderEntity;
import com.dellivery.ndr.entity.SettingEntity;
import com.dellivery.ndr.entity.WebhookEvent;
import com.dellivery.ndr.exception.ResourceNotFoundException;
import com.dellivery.ndr.repository.ConversationRepository;
import com.dellivery.ndr.repository.CustomerRepository;
import com.dellivery.ndr.repository.DeliveryAttemptRepository;
import com.dellivery.ndr.repository.IntegrationRepository;
import com.dellivery.ndr.repository.NdrCaseRepository;
import com.dellivery.ndr.repository.OrderRepository;
import com.dellivery.ndr.repository.SettingRepository;
import com.dellivery.ndr.repository.WebhookRepository;
import com.dellivery.ndr.util.JsonUtils;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TmsService {

    private final CustomerRepository customerRepository;
    private final OrderRepository orderRepository;
    private final NdrCaseRepository ndrCaseRepository;
    private final ConversationRepository conversationRepository;
    private final DeliveryAttemptRepository deliveryAttemptRepository;
    private final WebhookRepository webhookRepository;
    private final IntegrationRepository integrationRepository;
    private final SettingRepository settingRepository;
    private final AuditService auditService;
    private final JsonUtils jsonUtils;
    private final int defaultRtoCost;

    public TmsService(
        CustomerRepository customerRepository,
        OrderRepository orderRepository,
        NdrCaseRepository ndrCaseRepository,
        ConversationRepository conversationRepository,
        DeliveryAttemptRepository deliveryAttemptRepository,
        WebhookRepository webhookRepository,
        IntegrationRepository integrationRepository,
        SettingRepository settingRepository,
        AuditService auditService,
        JsonUtils jsonUtils,
        @Value("${app.roi.default-rto-cost-inr:175}") int defaultRtoCost
    ) {
        this.customerRepository = customerRepository;
        this.orderRepository = orderRepository;
        this.ndrCaseRepository = ndrCaseRepository;
        this.conversationRepository = conversationRepository;
        this.deliveryAttemptRepository = deliveryAttemptRepository;
        this.webhookRepository = webhookRepository;
        this.integrationRepository = integrationRepository;
        this.settingRepository = settingRepository;
        this.auditService = auditService;
        this.jsonUtils = jsonUtils;
        this.defaultRtoCost = Math.min(200, Math.max(150, defaultRtoCost));
    }

    public String normalizeNdrReason(String raw) {
        String s = (raw == null ? "" : raw).toLowerCase(Locale.ROOT).trim();
        if (s.contains("wrong") || s.contains("incomplete") || s.contains("address") || s.contains("addr")
            || s.contains("landmark") || s.contains("pincode") || s.contains("gate")
            || s.contains("पता") || s.contains("पत्ता")) {
            return "wrong_address";
        }
        if (s.contains("did_not_place") || s.contains("not placed") || s.contains("not ordered")
            || s.contains("not_ordered") || s.contains("fake") || s.contains("fraud") || s.contains("unaware")) {
            return "did_not_place_order";
        }
        if (s.contains("refuse") || s.contains("rejected") || s.contains("declined") || s.contains("denied")
            || s.contains("cod_dispute") || s.contains("cancel")) {
            return "refused_delivery";
        }
        if (s.contains("unreachable") || s.contains("not answered") || s.contains("no response")
            || s.contains("switched off") || s.contains("phone") || s.contains("call")) {
            return "customer_unreachable";
        }
        return "customer_unavailable";
    }

    public String normalizeLanguage(String raw, String city, String state) {
        String s = (raw == null ? "" : raw).toLowerCase(Locale.ROOT).trim();
        if (s.equals("mr") || s.startsWith("marathi") || s.contains("मराठी")) return "mr";
        if (s.equals("hi") || s.startsWith("hindi") || s.contains("हिंदी") || s.contains("हिन्दी")) return "hi";
        if (s.equals("en") || s.startsWith("english")) return "en";

        String geo = ((city == null ? "" : city) + " " + (state == null ? "" : state)).toLowerCase(Locale.ROOT);
        if (geo.contains("maharashtra") || geo.contains("pune") || geo.contains("nashik")
            || geo.contains("thane") || geo.contains("nagpur")) {
            return "mr";
        }
        if (geo.contains("delhi") || geo.contains("jaipur") || geo.contains("lucknow") || geo.contains("noida")
            || geo.contains("indore") || geo.contains("uttar pradesh") || geo.contains("rajasthan")
            || geo.contains("madhya pradesh")) {
            return "hi";
        }
        return "en";
    }

    public int getConfiguredRtoCost() {
        Optional<SettingEntity> row = settingRepository.findById("roi");
        if (row.isEmpty()) {
            return defaultRtoCost;
        }
        Map<String, Object> parsed = jsonUtils.toMap(row.get().getValueJson());
        Object valObj = parsed.get("rtoCostInr");
        if (valObj != null) {
            try {
                double val = Double.parseDouble(String.valueOf(valObj));
                if (Double.isFinite(val) && val >= 150 && val <= 200) {
                    return (int) Math.round(val);
                }
            } catch (NumberFormatException ignored) {
                // fallback
            }
        }
        return defaultRtoCost;
    }

    @Transactional
    public OrderEntity updateTmsOrderStatus(String orderId, String newStatus, String actor, Map<String, Object> details) {
        OrderEntity existing = orderRepository.findById(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Order " + orderId + " not found in TMS."));
        String previous = existing.getTmsStatus();
        Instant now = Instant.now();
        existing.setTmsStatus(newStatus);
        existing.setUpdatedAt(now);
        OrderEntity saved = orderRepository.save(existing);

        touchIntegration("int-tms-sim", now);

        Map<String, Object> logDetails = new LinkedHashMap<>();
        logDetails.put("previousStatus", previous);
        logDetails.put("newStatus", newStatus);
        if (details != null) {
            logDetails.putAll(details);
        }
        auditService.writeAuditLog("order", orderId, orderId, actor, "TMS_STATUS_UPDATED", logDetails);
        return saved;
    }

    @Transactional
    public WebhookIngestResult ingestNdrWebhook(NdrWebhookRequest input) {
        String eventType = (input.getEventType() != null && !input.getEventType().isBlank())
            ? input.getEventType().trim()
            : "NDR_CREATED";
        String orderId = input.getOrderId().trim();
        String rawReason = input.getReason().trim();
        String keyReason = rawReason.toLowerCase(Locale.ROOT);
        if (keyReason.length() > 48) {
            keyReason = keyReason.substring(0, 48);
        }

        String idempotencyKey = (input.getEventId() != null && !input.getEventId().isBlank())
            ? input.getEventId().trim()
            : eventType + ":" + orderId + ":" + keyReason;

        Optional<WebhookEvent> existingEvent = webhookRepository.findByIdempotencyKey(idempotencyKey);
        if (existingEvent.isPresent()) {
            WebhookEvent ev = existingEvent.get();
            Map<String, Object> parsed = jsonUtils.toMap(ev.getResponseJson());
            auditService.writeAuditLog("webhook", ev.getId(), orderId, "tms_webhook",
                "DUPLICATE_WEBHOOK_IGNORED", Map.of("idempotencyKey", idempotencyKey));
            return new WebhookIngestResult(
                true,
                ev.getId(),
                orderId,
                String.valueOf(parsed.getOrDefault("ndrCaseId", "ndr-" + orderId)),
                String.valueOf(parsed.getOrDefault("reason", normalizeNdrReason(rawReason))),
                String.valueOf(parsed.getOrDefault("language", "en")),
                "Duplicate NDR webhook event ignored via idempotency check."
            );
        }

        Instant now = Instant.now();
        String reason = normalizeNdrReason(rawReason);
        String language = normalizeLanguage(input.getPreferredLanguage(), input.getCity(), input.getState());
        boolean isDemo = input.getIsDemo() == null || input.getIsDemo();
        int rtoCost = getConfiguredRtoCost();
        String state = (input.getState() != null && !input.getState().isBlank()) ? input.getState().trim() : "Maharashtra";
        BigDecimal codAmount = input.getCodAmount() != null ? input.getCodAmount() : BigDecimal.ZERO;

        // Upsert customer by phone
        String phone = input.getCustomerPhone().trim();
        Customer customer = customerRepository.findFirstByPhone(phone).orElseGet(() -> {
            Customer c = new Customer();
            c.setId("cust-" + shortId());
            c.setName(input.getCustomerName().trim());
            c.setPhone(phone);
            c.setEmail(input.getCustomerEmail() != null && !input.getCustomerEmail().isBlank() ? input.getCustomerEmail().trim() : null);
            c.setPreferredLanguage(language);
            c.setCity(input.getCity().trim());
            c.setPincode(input.getPincode().trim());
            c.setState(state);
            c.setCreatedAt(now);
            c.setUpdatedAt(now);
            return customerRepository.save(c);
        });

        // Upsert order
        OrderEntity order = orderRepository.findById(orderId).orElse(null);
        if (order == null) {
            order = new OrderEntity();
            order.setId(orderId);
            String awb = (input.getAwbNumber() != null && !input.getAwbNumber().isBlank())
                ? input.getAwbNumber().trim()
                : "AWB" + String.valueOf(System.currentTimeMillis()).substring(Math.max(0, String.valueOf(System.currentTimeMillis()).length() - 9));
            order.setAwbNumber(awb);
            order.setCustomer(customer);
            order.setBrandName(input.getBrandName() != null && !input.getBrandName().isBlank() ? input.getBrandName().trim() : "Partner D2C Brand");
            order.setProductName(input.getProductName() != null && !input.getProductName().isBlank() ? input.getProductName().trim() : "COD Parcel");
            order.setPaymentMode("PREPAID".equalsIgnoreCase(input.getPaymentMode()) ? "PREPAID" : "COD");
            order.setCodAmount(codAmount);
            order.setShippingAddress(input.getShippingAddress().trim());
            order.setCity(input.getCity().trim());
            order.setState(state);
            order.setPincode(input.getPincode().trim());
            order.setCourierPartner(input.getCourierPartner() != null && !input.getCourierPartner().isBlank() ? input.getCourierPartner().trim() : "Dellivery Express");
            order.setTmsStatus("NDR_OPEN");
            order.setAttemptCount(1);
            order.setDemo(isDemo);
            order.setCreatedAt(now);
            order.setUpdatedAt(now);
            order = orderRepository.save(order);
        } else {
            order.setTmsStatus("NDR_OPEN");
            order.setAttemptCount(order.getAttemptCount() + 1);
            order.setUpdatedAt(now);
            order = orderRepository.save(order);
        }

        // Delivery attempt log
        long attemptNo = deliveryAttemptRepository.countByOrderId(orderId) + 1;
        DeliveryAttempt attempt = new DeliveryAttempt();
        attempt.setId("att-" + shortId());
        attempt.setOrder(order);
        attempt.setAttemptNumber((int) attemptNo);
        attempt.setAttemptedAt(now);
        attempt.setHubName(input.getHubName() != null && !input.getHubName().isBlank() ? input.getHubName().trim() : input.getCity().trim() + " Hub");
        attempt.setRiderName(input.getRiderName() != null && !input.getRiderName().isBlank() ? input.getRiderName().trim() : "Field Rider");
        attempt.setOutcome("FAILED_NDR");
        attempt.setReason(reason);
        attempt.setNotes(input.getNotes() != null && !input.getNotes().isBlank() ? input.getNotes().trim() : rawReason);
        deliveryAttemptRepository.save(attempt);

        // Upsert NDR case
        String priority = ("did_not_place_order".equals(reason) || "refused_delivery".equals(reason)
            || codAmount.compareTo(BigDecimal.valueOf(1500)) >= 0) ? "high" : "medium";

        NdrCase ndrCase = ndrCaseRepository.findByOrderId(orderId).orElse(null);
        boolean createdNewCase = false;
        if (ndrCase == null) {
            createdNewCase = true;
            ndrCase = new NdrCase();
            ndrCase.setId("ndr-" + orderId);
            ndrCase.setOrder(order);
            ndrCase.setCustomer(customer);
            ndrCase.setReason(reason);
            ndrCase.setRawReason(rawReason);
            ndrCase.setStatus("pending");
            ndrCase.setAiStage("validated");
            ndrCase.setDetectedLanguage(language);
            ndrCase.setConfidence(0.85);
            ndrCase.setRecommendation("Automated recovery recommended for " + reason.replace('_', ' ') + " in " + language.toUpperCase(Locale.ROOT) + ".");
            ndrCase.setPriority(priority);
            ndrCase.setRtoCostEstimate(BigDecimal.valueOf(rtoCost));
            ndrCase.setDemo(isDemo);
            ndrCase.setCreatedAt(now);
            ndrCase.setUpdatedAt(now);
            ndrCase = ndrCaseRepository.save(ndrCase);
        } else {
            ndrCase.setReason(reason);
            ndrCase.setRawReason(rawReason);
            ndrCase.setStatus("pending");
            ndrCase.setAiStage("validated");
            ndrCase.setUpdatedAt(now);
            ndrCase = ndrCaseRepository.save(ndrCase);
        }

        if (createdNewCase || conversationRepository.findByOrderId(orderId).isEmpty()) {
            Conversation conv = new Conversation();
            conv.setId("conv-" + orderId);
            conv.setNdrCase(ndrCase);
            conv.setOrder(order);
            conv.setCustomer(customer);
            conv.setLanguage(language);
            conv.setState("open");
            conv.setUnreadCount(0);
            conv.setCreatedAt(now);
            conv.setUpdatedAt(now);
            conversationRepository.save(conv);
        }

        // Persist idempotency webhook record
        String webhookId = "wh-" + shortId(10);
        Map<String, Object> responsePayload = new LinkedHashMap<>();
        responsePayload.put("ndrCaseId", ndrCase.getId());
        responsePayload.put("orderId", orderId);
        responsePayload.put("reason", reason);
        responsePayload.put("language", language);
        responsePayload.put("status", "pending");

        WebhookEvent ev = new WebhookEvent();
        ev.setId(webhookId);
        ev.setIdempotencyKey(idempotencyKey);
        ev.setEventType(eventType);
        ev.setOrderId(orderId);
        ev.setPayloadJson(jsonUtils.toJson(input));
        ev.setStatus("processed");
        ev.setResponseJson(jsonUtils.toJson(responsePayload));
        ev.setCreatedAt(now);
        webhookRepository.save(ev);

        touchIntegration("int-tms-sim", now);

        auditService.writeAuditLog("ndr_case", ndrCase.getId(), orderId, "tms_webhook", "NDR_CASE_CREATED", Map.of(
            "eventId", webhookId,
            "reason", reason,
            "language", language,
            "idempotencyKey", idempotencyKey
        ));

        return new WebhookIngestResult(
            false,
            webhookId,
            orderId,
            ndrCase.getId(),
            reason,
            language,
            "NDR event validated and recovery case created successfully."
        );
    }

    public void touchIntegration(String id, Instant ts) {
        Optional<IntegrationEntity> opt = integrationRepository.findById(id);
        if (opt.isPresent()) {
            IntegrationEntity ent = opt.get();
            ent.setLastSyncAt(ts);
            ent.setUpdatedAt(ts);
            integrationRepository.save(ent);
        }
    }

    private String shortId() {
        return shortId(8);
    }

    private String shortId(int len) {
        return UUID.randomUUID().toString().replace("-", "").substring(0, len);
    }

    public record WebhookIngestResult(
        boolean duplicate,
        String eventId,
        String orderId,
        String ndrCaseId,
        String reason,
        String language,
        String message
    ) {}
}

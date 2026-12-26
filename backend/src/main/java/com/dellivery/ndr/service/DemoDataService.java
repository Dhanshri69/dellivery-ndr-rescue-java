package com.dellivery.ndr.service;

import com.dellivery.ndr.ai.AiService;
import com.dellivery.ndr.entity.AgentAction;
import com.dellivery.ndr.entity.AuditLog;
import com.dellivery.ndr.entity.Conversation;
import com.dellivery.ndr.entity.Customer;
import com.dellivery.ndr.entity.DeliveryAttempt;
import com.dellivery.ndr.entity.IntegrationEntity;
import com.dellivery.ndr.entity.Message;
import com.dellivery.ndr.entity.NdrCase;
import com.dellivery.ndr.entity.OrderEntity;
import com.dellivery.ndr.entity.SettingEntity;
import com.dellivery.ndr.entity.User;
import com.dellivery.ndr.repository.AgentActionRepository;
import com.dellivery.ndr.repository.AuditLogRepository;
import com.dellivery.ndr.repository.ConversationRepository;
import com.dellivery.ndr.repository.CustomerRepository;
import com.dellivery.ndr.repository.DeliveryAttemptRepository;
import com.dellivery.ndr.repository.IntegrationRepository;
import com.dellivery.ndr.repository.MessageRepository;
import com.dellivery.ndr.repository.NdrCaseRepository;
import com.dellivery.ndr.repository.OrderRepository;
import com.dellivery.ndr.repository.SettingRepository;
import com.dellivery.ndr.repository.UserRepository;
import com.dellivery.ndr.repository.WebhookRepository;
import com.dellivery.ndr.util.JsonUtils;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Seeds the exact 22 demo orders (18 NDR cases + 4 healthy orders), settings,
 * integrations, and BCrypt-hashed admin operator user (ops@dellivery.ai / Rescue2026!).
 */
@Service
public class DemoDataService {

    private record ChatSeed(String sender, String body, long minutesOffset, String intent) {}

    private record DemoRecord(
        String orderId, String awb, String name, String phone, String email,
        String language, String city, String state, String pincode, String address,
        String brand, String product, double codAmount,
        String reason, String rawReason, String status, String tmsStatus, String stage,
        String recoveryAction, String recommendation, int daysAgo, String priority,
        String rider, String hub, String escalationReason, String lastReply,
        List<ChatSeed> chat
    ) {}

    private final UserRepository userRepository;
    private final CustomerRepository customerRepository;
    private final OrderRepository orderRepository;
    private final NdrCaseRepository ndrCaseRepository;
    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final AgentActionRepository agentActionRepository;
    private final DeliveryAttemptRepository deliveryAttemptRepository;
    private final AuditLogRepository auditLogRepository;
    private final IntegrationRepository integrationRepository;
    private final SettingRepository settingRepository;
    private final WebhookRepository webhookRepository;
    private final PasswordEncoder passwordEncoder;
    private final AiService aiService;
    private final JsonUtils jsonUtils;
    private final String operatorEmail;
    private final String operatorPassword;
    private final String operatorName;
    private final int defaultRtoCost;
    private final String geminiModel;

    public DemoDataService(
        UserRepository userRepository,
        CustomerRepository customerRepository,
        OrderRepository orderRepository,
        NdrCaseRepository ndrCaseRepository,
        ConversationRepository conversationRepository,
        MessageRepository messageRepository,
        AgentActionRepository agentActionRepository,
        DeliveryAttemptRepository deliveryAttemptRepository,
        AuditLogRepository auditLogRepository,
        IntegrationRepository integrationRepository,
        SettingRepository settingRepository,
        WebhookRepository webhookRepository,
        PasswordEncoder passwordEncoder,
        AiService aiService,
        JsonUtils jsonUtils,
        @Value("${app.demo.operator-email:ops@dellivery.ai}") String operatorEmail,
        @Value("${app.demo.operator-password:Rescue2026!}") String operatorPassword,
        @Value("${app.demo.operator-name:Aarav Kulkarni (Ops Lead)}") String operatorName,
        @Value("${app.roi.default-rto-cost-inr:175}") int defaultRtoCost,
        @Value("${app.ai.gemini-model:gemini-2.0-flash}") String geminiModel
    ) {
        this.userRepository = userRepository;
        this.customerRepository = customerRepository;
        this.orderRepository = orderRepository;
        this.ndrCaseRepository = ndrCaseRepository;
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.agentActionRepository = agentActionRepository;
        this.deliveryAttemptRepository = deliveryAttemptRepository;
        this.auditLogRepository = auditLogRepository;
        this.integrationRepository = integrationRepository;
        this.settingRepository = settingRepository;
        this.webhookRepository = webhookRepository;
        this.passwordEncoder = passwordEncoder;
        this.aiService = aiService;
        this.jsonUtils = jsonUtils;
        this.operatorEmail = operatorEmail;
        this.operatorPassword = operatorPassword;
        this.operatorName = operatorName;
        this.defaultRtoCost = Math.min(200, Math.max(150, defaultRtoCost));
        this.geminiModel = geminiModel;
    }

    @Transactional
    public void ensureAdminUser() {
        if (!userRepository.existsByEmailIgnoreCase(operatorEmail)) {
            Instant now = Instant.now();
            User admin = new User();
            admin.setId("op-demo-1");
            admin.setEmail(operatorEmail);
            admin.setPasswordHash(passwordEncoder.encode(operatorPassword));
            admin.setFullName(operatorName);
            admin.setRole("ADMIN");
            admin.setActive(true);
            admin.setCreatedAt(now);
            admin.setUpdatedAt(now);
            userRepository.save(admin);
        }
    }

    @Transactional
    public void ensureSettingsAndIntegrations() {
        Instant now = Instant.now();
        boolean hasGemini = aiService.getStatus().geminiConfigured();

        Map<String, Object> defaults = Map.of(
            "business", Map.of(
                "companyName", "Dellivery Logistics",
                "productName", "Dellivery NDR Rescue",
                "partnerBrandsCount", 2000,
                "supportEmail", operatorEmail,
                "supportPhone", "+91 22 4000 8800",
                "timezone", "Asia/Kolkata"
            ),
            "ai", Map.of(
                "provider", hasGemini ? "gemini" : "fallback",
                "model", geminiModel,
                "tone", "empathetic_concise",
                "autoTriggerOnWebhook", true,
                "requireCancelConfirmation", true,
                "maxAutoRetries", 2,
                "confidenceThreshold", 0.65
            ),
            "languages", Map.of(
                "enabled", List.of("en", "hi", "mr"),
                "defaultLanguage", "en",
                "autoDetect", true
            ),
            "roi", Map.of(
                "rtoCostInr", defaultRtoCost,
                "minRtoCostInr", 150,
                "maxRtoCostInr", 200,
                "currency", "INR"
            ),
            "notifications", Map.of(
                "escalationsEmail", true,
                "whatsappFailures", true,
                "webhookErrors", true,
                "dailyDigest", true
            )
        );

        for (Map.Entry<String, Object> e : defaults.entrySet()) {
            if (!settingRepository.existsById(e.getKey())) {
                settingRepository.save(new SettingEntity(e.getKey(), jsonUtils.toJson(e.getValue()), now));
            }
        }

        seedIntegration("int-tms-sim", "Dellivery TMS Simulator", "tms", "simulated", "/api/ndr/webhook",
            Map.of("mode", "local_simulator", "idempotencyEnabled", true, "retryLimit", 3), now);
        seedIntegration("int-gemini-ai", "Google Gemini AI Engine", "ai", hasGemini ? "connected" : "simulated",
            "https://generativelanguage.googleapis.com/v1beta/models/" + geminiModel,
            Map.of("model", geminiModel, "fallbackActive", !hasGemini, "supportedLanguages", List.of("en", "hi", "mr")), now);
        seedIntegration("int-whatsapp-bridge", "Dellivery Assist Chat Bridge", "messaging", "simulated", "/api/chat/message",
            Map.of("channel", "whatsapp_style_web", "typingIndicator", true, "quickReplies", true), now);
        seedIntegration("int-pilot-importer", "CSV / JSON Pilot Pack Importer", "dataset", "connected", "/api/ndr/import",
            Map.of("acceptedFormats", List.of("csv", "json"), "autoColumnMapping", true), now);
    }

    private void seedIntegration(String id, String name, String type, String status, String url, Map<String, Object> cfg, Instant now) {
        if (!integrationRepository.existsById(id)) {
            IntegrationEntity ent = new IntegrationEntity();
            ent.setId(id);
            ent.setName(name);
            ent.setType(type);
            ent.setStatus(status);
            ent.setEndpointUrl(url);
            ent.setConfigJson(jsonUtils.toJson(cfg));
            ent.setLastSyncAt(now);
            ent.setUpdatedAt(now);
            integrationRepository.save(ent);
        }
    }

    @Transactional
    public Map<String, Integer> seedDemoData(boolean force) {
        ensureAdminUser();
        ensureSettingsAndIntegrations();

        if (force) {
            webhookRepository.deleteAll();
            auditLogRepository.deleteAll();
            deliveryAttemptRepository.deleteAll();
            agentActionRepository.deleteAll();
            messageRepository.deleteAll();
            conversationRepository.deleteAll();
            ndrCaseRepository.deleteAll();
            orderRepository.deleteAll();
            customerRepository.deleteAll();
        } else if (orderRepository.count() > 0) {
            return Map.of("seededOrders", 0, "seededCases", 0);
        }

        int seededOrders = 0;
        int seededCases = 0;
        Instant baseNow = Instant.now();

        for (DemoRecord rec : demoRecords()) {
            Instant createdAt = baseNow.minus(Duration.ofDays(rec.daysAgo)).minus(Duration.ofMinutes(300));
            Instant updatedAt = baseNow.minus(Duration.ofDays(rec.daysAgo)).minus(Duration.ofMinutes(10));

            Customer cust = new Customer();
            cust.setId("cust-" + rec.orderId.toLowerCase());
            cust.setName(rec.name);
            cust.setPhone(rec.phone);
            cust.setEmail(rec.email);
            cust.setPreferredLanguage(rec.language);
            cust.setCity(rec.city);
            cust.setPincode(rec.pincode);
            cust.setState(rec.state);
            cust.setCreatedAt(createdAt);
            cust.setUpdatedAt(updatedAt);
            cust = customerRepository.save(cust);

            OrderEntity order = new OrderEntity();
            order.setId(rec.orderId);
            order.setAwbNumber(rec.awb);
            order.setCustomer(cust);
            order.setBrandName(rec.brand);
            order.setProductName(rec.product);
            order.setPaymentMode("COD");
            order.setCodAmount(BigDecimal.valueOf(rec.codAmount));
            order.setShippingAddress(rec.address);
            order.setCity(rec.city);
            order.setState(rec.state);
            order.setPincode(rec.pincode);
            order.setCourierPartner("Dellivery Express");
            order.setTmsStatus(rec.tmsStatus);
            order.setScheduledDate("recovered".equals(rec.status) ? LocalDate.now().plusDays(1).toString() : null);
            order.setAttemptCount(1);
            order.setDemo(true);
            order.setCreatedAt(createdAt);
            order.setUpdatedAt(updatedAt);
            order = orderRepository.save(order);
            seededOrders++;

            DeliveryAttempt att = new DeliveryAttempt();
            att.setId("att-" + rec.orderId + "-1");
            att.setOrder(order);
            att.setAttemptNumber(1);
            att.setAttemptedAt(createdAt);
            att.setHubName(rec.hub);
            att.setRiderName(rec.rider);
            att.setOutcome(rec.reason != null ? "FAILED_NDR" : ("DELIVERED".equals(rec.tmsStatus) ? "DELIVERED" : "IN_TRANSIT"));
            att.setReason(rec.reason);
            att.setNotes(rec.rawReason != null ? rec.rawReason : ("DELIVERED".equals(rec.tmsStatus) ? "Delivered on first attempt" : "Out for linehaul"));
            deliveryAttemptRepository.save(att);

            if (rec.reason == null || rec.status == null) continue;

            NdrCase ndr = new NdrCase();
            ndr.setId("ndr-" + rec.orderId);
            ndr.setOrder(order);
            ndr.setCustomer(cust);
            ndr.setReason(rec.reason);
            ndr.setRawReason(rec.rawReason != null ? rec.rawReason : rec.reason);
            ndr.setStatus(rec.status);
            ndr.setAiStage(rec.stage != null ? rec.stage : "validated");
            ndr.setDetectedLanguage(rec.language);
            ndr.setLastIntent(deriveLastIntent(rec));
            ndr.setConfidence("pending".equals(rec.status) ? 0.88 : 0.94);
            ndr.setRecoveryAction(rec.recoveryAction);
            ndr.setRecommendation(rec.recommendation);
            ndr.setCustomerLastReply(rec.lastReply);
            ndr.setEscalationReason(rec.escalationReason);
            ndr.setPriority(rec.priority != null ? rec.priority : "medium");
            ndr.setRtoCostEstimate(BigDecimal.valueOf(defaultRtoCost));
            ndr.setRecoveredAt("recovered".equals(rec.status) ? updatedAt : null);
            ndr.setDemo(true);
            ndr.setCreatedAt(createdAt);
            ndr.setUpdatedAt(updatedAt);
            ndr = ndrCaseRepository.save(ndr);
            seededCases++;

            Conversation conv = new Conversation();
            conv.setId("conv-" + rec.orderId);
            conv.setNdrCase(ndr);
            conv.setOrder(order);
            conv.setCustomer(cust);
            conv.setLanguage(rec.language);
            conv.setState(("recovered".equals(rec.status) || "cancelled".equals(rec.status)) ? "resolved"
                : ("escalated".equals(rec.status) ? "escalated" : "open"));
            conv.setUnreadCount(0);
            conv.setLastMessageAt(rec.chat != null && !rec.chat.isEmpty() ? updatedAt : null);
            conv.setCreatedAt(createdAt);
            conv.setUpdatedAt(updatedAt);
            conv = conversationRepository.save(conv);

            if (rec.chat != null) {
                for (ChatSeed cs : rec.chat) {
                    Message m = new Message();
                    m.setId("msg-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8));
                    m.setConversation(conv);
                    m.setOrder(order);
                    m.setSender(cs.sender);
                    m.setBody(cs.body);
                    m.setLanguage(rec.language);
                    m.setIntent(cs.intent);
                    m.setMetadataJson(jsonUtils.toJson(Map.of("demo", true)));
                    m.setCreatedAt(baseNow.plus(Duration.ofMinutes(cs.minutesOffset)));
                    messageRepository.save(m);
                }
            }

            if (rec.recoveryAction != null) {
                AgentAction act = new AgentAction();
                act.setId("act-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8));
                act.setNdrCase(ndr);
                act.setOrder(order);
                act.setToolName(rec.recoveryAction);
                act.setInputJson(jsonUtils.toJson(Map.of("orderId", rec.orderId, "source", "demo_seed")));
                act.setOutputJson(jsonUtils.toJson(Map.of("success", true, "tmsStatus", rec.tmsStatus, "message", "Executed " + rec.recoveryAction)));
                act.setStatus("success");
                act.setDurationMs(140L + ThreadLocalRandom.current().nextInt(180));
                act.setProvider("fallback");
                act.setCreatedAt(updatedAt);
                agentActionRepository.save(act);
            }

            AuditLog imported = new AuditLog();
            imported.setId("aud-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8));
            imported.setEntityType("ndr_case");
            imported.setEntityId(ndr.getId());
            imported.setOrderId(rec.orderId);
            imported.setActor("tms_simulator");
            imported.setAction("NDR_EVENT_IMPORTED");
            imported.setDetailsJson(jsonUtils.toJson(Map.of("reason", rec.reason, "brand", rec.brand, "demo", true)));
            imported.setCreatedAt(createdAt);
            auditLogRepository.save(imported);

            if ("recovered".equals(rec.status)) {
                AuditLog recLog = new AuditLog();
                recLog.setId("aud-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8));
                recLog.setEntityType("order");
                recLog.setEntityId(rec.orderId);
                recLog.setOrderId(rec.orderId);
                recLog.setActor("ai_agent");
                recLog.setAction("TMS_STATUS_UPDATED");
                recLog.setDetailsJson(jsonUtils.toJson(Map.of("tmsStatus", rec.tmsStatus, "recoveryAction", rec.recoveryAction != null ? rec.recoveryAction : "", "demo", true)));
                recLog.setCreatedAt(updatedAt);
                auditLogRepository.save(recLog);
            }
        }

        return Map.of("seededOrders", seededOrders, "seededCases", seededCases);
    }

    private String deriveLastIntent(DemoRecord rec) {
        if ("recovered".equals(rec.status)) {
            if ("update_delivery_address".equals(rec.recoveryAction)) return "update_address";
            if ("confirm_delivery".equals(rec.recoveryAction)) return "confirm_order";
            return "reschedule";
        }
        if ("escalated".equals(rec.status)) return "human_support";
        if ("cancelled".equals(rec.status)) return "confirm_cancel";
        return null;
    }

    private List<DemoRecord> demoRecords() {
        return List.of(
            new DemoRecord("DLV-1042", "AWB908211042", "Snehal Kulkarni", "+919820411042", "snehal.kulkarni@example.in", "mr",
                "Pune", "Maharashtra", "411038", "Flat 402, Shivneri Heights, Kothrud Depot Road, Pune",
                "AyurGlow Skincare", "Kumkumadi Night Serum (30ml)", 1299,
                "customer_unavailable", "CNEE_NOT_HOME - Door locked at 2:15 PM", "pending", "NDR_OPEN", "validated",
                null, "Send Marathi WhatsApp prompt offering tomorrow morning/evening reschedule slot.", 0, "high",
                "Ramesh Pawar", "Pune Kothrud Hub", null, null, null),
            new DemoRecord("DLV-1043", "AWB908211043", "Rahul Sharma", "+919811221043", "rahul.sharma@example.in", "hi",
                "Jaipur", "Rajasthan", "302019", "Plot 18, Vaishali Nagar, Near Amrapali Circle, Jaipur",
                "VedaFit Nutrition", "Plant Protein Chocolate (1kg)", 1849,
                "wrong_address", "INCOMPLETE_ADDR - House/building landmark missing", "pending", "NDR_OPEN", "validated",
                null, "Request landmark/updated street address in Hindi before next dispatch.", 0, "high",
                "Mahesh Verma", "Jaipur Vaishali Hub", null, null, null),
            new DemoRecord("DLV-1044", "AWB908211044", "Ananya Nair", "+919845331044", "ananya.nair@example.in", "en",
                "Bengaluru", "Karnataka", "560038", "12th Main, HAL 2nd Stage, Indiranagar, Bengaluru",
                "Deccan Brew Co", "Filter Coffee Sampler Box", 799,
                "customer_unreachable", "PHONE_NOT_ANSWERED - 3 call attempts unanswered", "pending", "NDR_OPEN", "validated",
                null, "Engage via chat in English to confirm delivery availability or preferred slot.", 0, "medium",
                "Kiran Gowda", "BLR Indiranagar Hub", null, null, null),
            new DemoRecord("DLV-1045", "AWB908211045", "Amit Deshmukh", "+919765441045", "amit.deshmukh@example.in", "mr",
                "Nashik", "Maharashtra", "422005", "B-12, Sahyadri Residency, College Road, Nashik",
                "StrideX Footwear", "CloudRun Sneakers (UK 9)", 2499,
                "refused_delivery", "CONSIGNEE_REFUSED - Customer unsure about COD amount", "pending", "NDR_OPEN", "validated",
                null, "Clarify order details and COD amount; require explicit confirmation before cancelling.", 1, "high",
                "Santosh Jadhav", "Nashik Central Hub", null, null, null),
            new DemoRecord("DLV-1046", "AWB908211046", "Priya Tiwari", "+919935551046", "priya.tiwari@example.in", "hi",
                "Lucknow", "Uttar Pradesh", "226010", "3/45, Gomti Nagar, Near Patrakarpuram, Lucknow",
                "KalaCraft Studio", "Handloom Cotton Kurta Set", 1599,
                "did_not_place_order", "NOT_ORDERED - Family member unaware of shipment", "awaiting_customer", "NDR_OPEN", "awaiting_reply",
                null, "Verify order ownership or escalate if suspected fake/duplicate COD order.", 1, "high",
                "Deepak Singh", "LKO Gomti Nagar Hub", null, null,
                List.of(new ChatSeed("ai", "नमस्ते Priya जी! आपका KalaCraft Studio का ऑर्डर DLV-1046 (₹1,599 COD) आज डिलीवर नहीं हो पाया क्योंकि डिलीवरी के समय बताया गया कि यह ऑर्डर आपने नहीं किया। कृपया पुष्टि करें कि क्या आप यह ऑर्डर लेना चाहते हैं?", -45, null))),
            new DemoRecord("DLV-1047", "AWB908211047", "Rohan Mehta", "+919820661047", "rohan.mehta@example.in", "en",
                "Mumbai", "Maharashtra", "400053", "Flat 904, Crystal Towers, Andheri West, Mumbai",
                "UrbanCotton India", "Supima Oversized Tee Pack (3x)", 1499,
                "customer_unavailable", "CNEE_OUT_OF_STATION - Back tomorrow evening", "awaiting_customer", "NDR_OPEN", "awaiting_reply",
                null, "Collect confirmed reschedule date for re-attempt.", 1, "medium",
                "Imran Shaikh", "MUM Andheri West Hub", null, null,
                List.of(new ChatSeed("ai", "Hello Rohan! We could not deliver your UrbanCotton India order DLV-1047 (₹1,499 COD) today because you were unavailable. Would you like to reschedule delivery for tomorrow or choose another date?", -30, null))),
            new DemoRecord("DLV-1031", "AWB908211031", "Kavita Patil", "+919850111031", "kavita.patil@example.in", "mr",
                "Pune", "Maharashtra", "411014", "Flat 201, Ganesh Krupa, Viman Nagar, Near Phoenix Mall, Pune",
                "AyurGlow Skincare", "Saffron Glow Day Cream", 899,
                "customer_unavailable", "DOOR_LOCKED - Re-attempt required", "recovered", "RESCHEDULED", "completed",
                "reschedule_delivery", "Rescheduled to next business day as confirmed by customer.", 0, "medium",
                "Akash Shinde", "Pune Viman Nagar Hub", null, "उद्या संध्याकाळी ५ नंतर पाठवा",
                List.of(
                    new ChatSeed("ai", "नमस्कार Kavita जी! आज तुमची ऑर्डर DLV-1031 (AyurGlow Skincare - ₹899 COD) डिलिव्हर होऊ शकली नाही. तुम्हाला डिलिव्हरी पुन्हा शेड्यूल करायची आहे का?", -180, null),
                    new ChatSeed("customer", "उद्या संध्याकाळी ५ नंतर पाठवा", -165, "reschedule"),
                    new ChatSeed("ai", "धन्यवाद! तुमची ऑर्डर DLV-1031 उद्यासाठी पुन्हा शेड्यूल करण्यात आली आहे आणि TMS अपडेट झाले आहे.", -164, null)
                )),
            new DemoRecord("DLV-1032", "AWB908211032", "Vikram Joshi", "+919810221032", "vikram.joshi@example.in", "hi",
                "Delhi", "Delhi", "110017", "H.No 44B, Second Floor, Malviya Nagar Main Market, New Delhi",
                "VedaFit Nutrition", "Electrolyte Hydration Mix", 699,
                "wrong_address", "ADDR_NOT_FOUND - Floor number missing", "recovered", "ADDRESS_UPDATED", "completed",
                "update_delivery_address", "Address updated with floor and landmark; pushed to TMS.", 1, "high",
                "Sandeep Kumar", "DEL Malviya Nagar Hub", null, "सही पता है: H.No 44B, Second Floor, Malviya Nagar Main Market, New Delhi",
                List.of(
                    new ChatSeed("ai", "नमस्ते Vikram जी! आपका ऑर्डर DLV-1032 डिलीवर नहीं हो पाया क्योंकि पता अधूरा था। कृपया पूरा पता या लैंडमार्क शेयर करें।", -1440, null),
                    new ChatSeed("customer", "सही पता है: H.No 44B, Second Floor, Malviya Nagar Main Market, New Delhi", -1425, "update_address"),
                    new ChatSeed("ai", "बहुत धन्यवाद! आपका नया पता अपडेट कर दिया गया है और TMS में सिंक हो गया है।", -1424, null)
                )),
            new DemoRecord("DLV-1033", "AWB908211033", "Meera Iyer", "+919840331033", "meera.iyer@example.in", "en",
                "Hyderabad", "Telangana", "500081", "Plot 77, Madhapur Cyber Colony, Hyderabad",
                "Deccan Brew Co", "Cold Brew Concentrate (500ml)", 549,
                "customer_unreachable", "SWITCHED_OFF - Phone unreachable", "recovered", "OUT_FOR_DELIVERY", "completed",
                "confirm_delivery", "Customer confirmed availability; order marked Out for Delivery.", 1, "medium",
                "Srinivas Rao", "HYD Madhapur Hub", null, "Yes, please deliver today, I am available now.",
                List.of(
                    new ChatSeed("ai", "Hello Meera! Our rider could not reach you by phone for order DLV-1033 (₹549 COD). Please confirm if you still want this order delivered.", -1300, null),
                    new ChatSeed("customer", "Yes, please deliver today, I am available now.", -1290, "confirm_order"),
                    new ChatSeed("ai", "Confirmed! Your order DLV-1033 is queued for re-delivery and TMS has been updated.", -1289, null)
                )),
            new DemoRecord("DLV-1034", "AWB908211034", "Sagar Bhosale", "+919762441034", "sagar.bhosale@example.in", "mr",
                "Thane", "Maharashtra", "400602", "B-503, Lake View Towers, Ghodbunder Road, Thane",
                "StrideX Footwear", "TrailGrip Hiking Boots", 3199,
                "wrong_address", "GATE_CLOSED - Wrong wing listed", "recovered", "ADDRESS_UPDATED", "completed",
                "update_delivery_address", "Corrected wing from A to B; updated in TMS.", 2, "high",
                "Nitin More", "Thane West Hub", null, "माझा पत्ता B-503, Lake View Towers, Ghodbunder Road, Thane असा अपडेट करा.",
                List.of(
                    new ChatSeed("ai", "नमस्कार Sagar जी! चुकीच्या पत्त्यामुळे ऑर्डर DLV-1034 डिलिव्हर होऊ शकली नाही. कृपया अचूक पत्ता पाठवाल का?", -2880, null),
                    new ChatSeed("customer", "माझा पत्ता B-503, Lake View Towers, Ghodbunder Road, Thane असा अपडेट करा.", -2870, "update_address"),
                    new ChatSeed("ai", "तुमचा पत्ता यशस्वीरित्या अपडेट केला आहे आणि डिलिव्हरी पुन्हा शेड्यूल केली जाईल.", -2869, null)
                )),
            new DemoRecord("DLV-1035", "AWB908211035", "Neha Verma", "+919899551035", "neha.verma@example.in", "hi",
                "Noida", "Uttar Pradesh", "201301", "Tower C-1102, Sector 62, Noida",
                "KalaCraft Studio", "Block Print Bedsheet (King)", 1999,
                "customer_unavailable", "OFFICE_CLOSED - Weekend delivery attempt", "recovered", "RESCHEDULED", "completed",
                "reschedule_delivery", "Rescheduled for weekday slot.", 2, "medium",
                "Arjun Yadav", "Noida Sector 62 Hub", null, "कल डिलीवरी कर दीजिए", null),
            new DemoRecord("DLV-1036", "AWB908211036", "Siddharth Rao", "+919823661036", "siddharth.rao@example.in", "en",
                "Pune", "Maharashtra", "411001", "14, Koregaon Park Lane 5, Pune",
                "UrbanCotton India", "Linen Summer Shirt (Navy)", 1799,
                "customer_unavailable", "CNEE_TRAVELLING - Requested hold", "recovered", "DELIVERED", "completed",
                "reschedule_delivery", "Delivered successfully on rescheduled slot.", 3, "low",
                "Prashant Kale", "Pune KP Hub", null, "Please reschedule to tomorrow.", null),
            new DemoRecord("DLV-1037", "AWB908211037", "Pooja Sawant", "+919867771037", "pooja.sawant@example.in", "mr",
                "Nagpur", "Maharashtra", "440010", "Plot 9, Dharampeth Extension, Nagpur",
                "AyurGlow Skincare", "Vitamin C Face Wash Duo", 649,
                "customer_unreachable", "NO_RESPONSE - Network issue", "recovered", "RESCHEDULED", "completed",
                "confirm_delivery", "Confirmed via chat; next dispatch triggered.", 3, "low",
                "Vinod Thakur", "Nagpur Central Hub", null, "हो, मला ही ऑर्डर हवी आहे.", null),
            new DemoRecord("DLV-1038", "AWB908211038", "Arjun Kapoor", "+919818881038", "arjun.kapoor@example.in", "en",
                "Gurugram", "Haryana", "122002", "DLF Phase 3, U-Block 22/10, Gurugram",
                "VedaFit Nutrition", "Omega-3 Fish Oil (90 caps)", 849,
                "wrong_address", "PINCODE_MISMATCH - Block landmark unclear", "recovered", "ADDRESS_UPDATED", "completed",
                "update_delivery_address", "Updated U-Block landmark in TMS.", 4, "medium",
                "Ravi Chauhan", "GGN DLF Hub", null, "Update address to DLF Phase 3, U-Block 22/10 near Rapid Metro", null),
            new DemoRecord("DLV-1039", "AWB908211039", "Sunita Gupta", "+919910991039", "sunita.gupta@example.in", "hi",
                "Indore", "Madhya Pradesh", "452010", "56, Vijay Nagar Scheme 54, Indore",
                "KalaCraft Studio", "Brass Diya Gift Set", 1199,
                "customer_unavailable", "CNEE_NOT_HOME - Morning attempt missed", "recovered", "DELIVERED", "completed",
                "reschedule_delivery", "Evening delivery slot succeeded.", 4, "low",
                "Mohan Patel", "Indore Vijay Nagar Hub", null, "कल शाम को भेज दीजिए", null),
            new DemoRecord("DLV-1040", "AWB908211040", "Devika Menon", "+919847001040", "devika.menon@example.in", "en",
                "Mumbai", "Maharashtra", "400016", "101, Sea Breeze Apt, Mahim West, Mumbai",
                "Deccan Brew Co", "Pour-Over Ceramic Dripper", 1399,
                "customer_unavailable", "CNEE_REQUESTED_NEXT_DAY", "recovered", "DELIVERED", "completed",
                "reschedule_delivery", "Re-delivered and paid via COD.", 5, "low",
                "Harish Parab", "MUM Mahim Hub", null, "Reschedule to tomorrow please.", null),
            new DemoRecord("DLV-1041", "AWB908211041", "Kunal Agarwal", "+919829111041", "kunal.agarwal@example.in", "hi",
                "Pune", "Maharashtra", "411057", "Flat 604, Blue Ridge, Hinjewadi Phase 1, Pune",
                "StrideX Footwear", "Slip-On Recovery Sandals", 999,
                "refused_delivery", "REFUSED_COD_DISPUTE - Customer asked for human support", "escalated", "HOLD_FOR_OPERATOR", "escalated",
                "escalate_to_human", "Operator review required: customer says discount coupon was not applied on COD invoice.", 2, "high",
                "Raju Chavan", "Pune Hinjewadi Hub", "Customer disputed COD invoice amount (₹999 vs ₹799 expected).", "मुझे कस्टमर सपोर्ट से बात करनी है, बिल ज्यादा आ रहा है।",
                List.of(
                    new ChatSeed("ai", "नमस्ते Kunal जी! ऑर्डर DLV-1041 (₹999 COD) डिलीवर नहीं हो पाया। क्या मैं आपकी मदद कर सकता हूँ?", -2400, null),
                    new ChatSeed("customer", "मुझे कस्टमर सपोर्ट से बात करनी है, बिल ज्यादा आ रहा है।", -2390, "human_support"),
                    new ChatSeed("ai", "आपका केस हमारी सपोर्ट टीम को ट्रांसफर कर दिया गया है। हमारे ऑपरेटर जल्द ही आपसे संपर्क करेंगे।", -2389, null)
                )),
            new DemoRecord("DLV-1048", "AWB908211048", "Farhan Khan", "+919821221048", "farhan.khan@example.in", "en",
                "Mumbai", "Maharashtra", "400050", "302, Hill Road Residency, Bandra West, Mumbai",
                "UrbanCotton India", "Heavyweight Hoodie (Black)", 2199,
                "did_not_place_order", "FRAUD_SUSPECTED - Explicitly cancelled after confirmation", "cancelled", "CANCELLED", "completed",
                "cancel_order", "Cancelled after explicit customer confirmation; prevented repeated delivery waste.", 3, "high",
                "Salim Qureshi", "MUM Bandra Hub", null, "YES CANCEL", null),
            // 4 healthy non-NDR orders so totalOrders != failedDeliveries
            new DemoRecord("DLV-1051", "AWB908211051", "Aditi Kulkarni", "+919822331051", "aditi.k@example.in", "mr",
                "Pune", "Maharashtra", "411004", "Deccan Gymkhana, FC Road, Pune",
                "AyurGlow Skincare", "Aloe Hydration Gel", 499,
                null, null, null, "DELIVERED", null, null, null, 1, null, "Ramesh Pawar", "Pune Deccan Hub", null, null, null),
            new DemoRecord("DLV-1052", "AWB908211052", "Manish Patel", "+919825441052", "manish.p@example.in", "hi",
                "Ahmedabad", "Gujarat", "380015", "Satellite Road, Prahlad Nagar, Ahmedabad",
                "VedaFit Nutrition", "Creatine Monohydrate (250g)", 799,
                null, null, null, "DELIVERED", null, null, null, 2, null, "Bhavesh Desai", "AMD Satellite Hub", null, null, null),
            new DemoRecord("DLV-1053", "AWB908211053", "Riya Sen", "+919830551053", "riya.s@example.in", "en",
                "Kolkata", "West Bengal", "700019", "Ballygunge Circular Rd, Kolkata",
                "KalaCraft Studio", "Terracotta Tea Cup Set", 949,
                null, null, null, "IN_TRANSIT", null, null, null, 0, null, "Souvik Das", "CCU Ballygunge Hub", null, null, null),
            new DemoRecord("DLV-1054", "AWB908211054", "Nikhil Rao", "+919886661054", "nikhil.r@example.in", "en",
                "Bengaluru", "Karnataka", "560001", "MG Road Residency, Bengaluru",
                "Deccan Brew Co", "French Press Starter Kit", 1699,
                null, null, null, "DELIVERED", null, null, null, 4, null, "Kiran Gowda", "BLR Central Hub", null, null, null)
        );
    }
}

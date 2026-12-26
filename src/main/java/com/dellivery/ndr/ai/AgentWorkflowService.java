package com.dellivery.ndr.ai;

import com.dellivery.ndr.ai.AiModels.AiTurnAnalysis;
import com.dellivery.ndr.ai.AiModels.OrderContext;
import com.dellivery.ndr.ai.AiModels.OutreachResult;
import com.dellivery.ndr.audit.AuditService;
import com.dellivery.ndr.dto.ChatMessageRequest;
import com.dellivery.ndr.dto.ToolResult;
import com.dellivery.ndr.entity.Conversation;
import com.dellivery.ndr.entity.Customer;
import com.dellivery.ndr.entity.Message;
import com.dellivery.ndr.entity.NdrCase;
import com.dellivery.ndr.entity.OrderEntity;
import com.dellivery.ndr.exception.ApiException;
import com.dellivery.ndr.exception.ResourceNotFoundException;
import com.dellivery.ndr.repository.ConversationRepository;
import com.dellivery.ndr.repository.MessageRepository;
import com.dellivery.ndr.repository.NdrCaseRepository;
import com.dellivery.ndr.repository.OrderRepository;
import com.dellivery.ndr.util.JsonUtils;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Orchestrates the complete 14-step stateful NDR recovery workflow.
 */
@Service
public class AgentWorkflowService {

    private final NdrCaseRepository ndrCaseRepository;
    private final OrderRepository orderRepository;
    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final AiService aiService;
    private final AgentToolExecutor toolExecutor;
    private final AuditService auditService;
    private final JsonUtils jsonUtils;

    public AgentWorkflowService(
        NdrCaseRepository ndrCaseRepository,
        OrderRepository orderRepository,
        ConversationRepository conversationRepository,
        MessageRepository messageRepository,
        AiService aiService,
        AgentToolExecutor toolExecutor,
        AuditService auditService,
        JsonUtils jsonUtils
    ) {
        this.ndrCaseRepository = ndrCaseRepository;
        this.orderRepository = orderRepository;
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.aiService = aiService;
        this.toolExecutor = toolExecutor;
        this.auditService = auditService;
        this.jsonUtils = jsonUtils;
    }

    @Transactional
    public Map<String, Object> triggerAgentForOrder(String orderId, String languageOverride, String actor) {
        List<ToolResult> toolsExecuted = new ArrayList<>();

        // Steps 1-3: Receive event, validate order & customer
        ToolResult detailsRes = toolExecutor.getOrderDetails(orderId, "fallback");
        toolsExecuted.add(detailsRes);
        if (!detailsRes.success()) {
            throw new ResourceNotFoundException(detailsRes.message());
        }

        // Steps 4-5: Classify NDR failure reason
        ToolResult classRes = toolExecutor.classifyNdrReason(orderId, "fallback");
        toolsExecuted.add(classRes);

        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("NDR case for " + orderId + " not found."));
        OrderEntity order = ndr.getOrder();
        Customer customer = ndr.getCustomer();

        // Step 6: Detect / select customer language
        String selectedLang = (languageOverride != null && List.of("en", "hi", "mr").contains(languageOverride))
            ? languageOverride
            : (ndr.getDetectedLanguage() != null ? ndr.getDetectedLanguage() : customer.getPreferredLanguage());

        ndr.setDetectedLanguage(selectedLang);
        ndr.setAiStage("language_selected");
        ndr.setStatus("ai_active");
        ndr.setUpdatedAt(Instant.now());
        ndrCaseRepository.save(ndr);

        // Step 7: Generate personalized recovery message (Gemini API or deterministic fallback)
        OrderContext ctx = toOrderContext(order, customer, ndr, selectedLang);
        OutreachResult outreach = aiService.generateOutreachMessage(ctx);

        // Step 8: Send customer outreach message
        ToolResult sendRes = toolExecutor.sendCustomerMessage(order.getId(), outreach.message(), selectedLang, null, outreach.provider());
        toolsExecuted.add(sendRes);
        if (!sendRes.success()) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, sendRes.message());
        }

        ndr.setStatus("awaiting_customer");
        ndr.setAiStage("awaiting_reply");
        ndr.setDetectedLanguage(selectedLang);
        ndr.setRecommendation("Outreach sent in " + selectedLang.toUpperCase(Locale.ROOT) + " via " + outreach.provider() + ". Waiting for customer response.");
        ndr.setUpdatedAt(Instant.now());
        ndrCaseRepository.save(ndr);

        auditService.writeAuditLog("ndr_case", ndr.getId(), order.getId(), actor != null ? actor : "ai_agent",
            "AI_RECOVERY_TRIGGERED", Map.of(
                "language", selectedLang,
                "provider", outreach.provider(),
                "toolCount", toolsExecuted.size()
            ));

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("orderId", order.getId());
        response.put("provider", outreach.provider());
        response.put("language", selectedLang);
        response.put("messageSent", outreach.message());
        response.put("stage", "awaiting_reply");
        response.put("toolsExecuted", toolsExecuted);
        return response;
    }

    @Transactional
    public Map<String, Object> processCustomerMessage(ChatMessageRequest req) {
        String orderId = req.orderId().trim();
        String messageText = req.message().trim();

        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Order or NDR case " + orderId + " not found."));
        OrderEntity order = ndr.getOrder();
        Customer customer = ndr.getCustomer();
        Instant now = Instant.now();

        Conversation conv = toolExecutor.ensureConversation(ndr, now);
        String currentLang = (req.language() != null && !req.language().isBlank())
            ? req.language()
            : ndr.getDetectedLanguage();

        // Step 9: Persist incoming customer message
        Message custMsg = new Message();
        custMsg.setId("msg-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
        custMsg.setConversation(conv);
        custMsg.setOrder(order);
        custMsg.setSender("customer");
        custMsg.setBody(messageText);
        custMsg.setLanguage(currentLang);
        Map<String, Object> meta = new LinkedHashMap<>();
        meta.put("explicitDate", req.explicitDate());
        meta.put("explicitAddress", req.explicitAddress());
        meta.put("explicitAction", req.explicitAction());
        custMsg.setMetadataJson(jsonUtils.toJson(meta));
        custMsg.setCreatedAt(now);
        messageRepository.save(custMsg);

        // Step 10: Detect customer language & intent
        OrderContext ctx = toOrderContext(order, customer, ndr, ndr.getDetectedLanguage());
        AiTurnAnalysis analysis = aiService.analyzeCustomerReply(messageText, ctx, req.language());

        // Handle explicit structured UI actions cleanly (still backend-validated!)
        if (req.explicitDate() != null && !req.explicitDate().isBlank()) {
            String d = req.explicitDate().trim();
            analysis = new AiTurnAnalysis(
                analysis.provider(), analysis.detectedLanguage(), "reschedule", 0.99, d, null,
                aiService.localize(analysis.detectedLanguage(),
                    "Done! Your order " + orderId + " has been rescheduled for " + d + " and our TMS has been updated.",
                    "हो गया! आपका ऑर्डर " + orderId + " दिनांक " + d + " के लिए दोबारा शेड्यूल कर दिया गया है और TMS अपडेट हो गया है।",
                    "झाले! तुमची ऑर्डर " + orderId + " दिनांक " + d + " साठी पुन्हा शेड्यूल करण्यात आली आहे आणि TMS अपडेट झाले आहे."),
                "Reschedule order to " + d + ".", null
            );
        } else if (req.explicitAddress() != null && !req.explicitAddress().isBlank()) {
            String addr = req.explicitAddress().trim();
            analysis = new AiTurnAnalysis(
                analysis.provider(), analysis.detectedLanguage(), "update_address", 0.99, null, addr,
                aiService.localize(analysis.detectedLanguage(),
                    "Thank you! Order " + orderId + " address has been updated to \"" + addr + "\" and synced to our TMS.",
                    "धन्यवाद! ऑर्डर " + orderId + " का नया पता \"" + addr + "\" अपडेट कर दिया गया है और TMS में सिंक हो गया है।",
                    "धन्यवाद! ऑर्डर " + orderId + " साठी नवीन पत्ता \"" + addr + "\" अपडेट केला आहे आणि TMS मध्ये सिंक केला आहे."),
                "Update address and push to TMS.", null
            );
        } else if ("confirm_cancel".equals(req.explicitAction())) {
            analysis = new AiTurnAnalysis(
                analysis.provider(), analysis.detectedLanguage(), "confirm_cancel", 1.0, null, null,
                aiService.localize(analysis.detectedLanguage(),
                    "Your order " + orderId + " has been cancelled as explicitly confirmed and our TMS has been updated.",
                    "आपकी स्पष्ट पुष्टि के बाद ऑर्डर " + orderId + " रद्द कर दिया गया है और TMS अपडेट हो गया है।",
                    "तुमच्या स्पष्ट संमतीनंतर ऑर्डर " + orderId + " रद्द करण्यात आली आहे आणि TMS अपडेट झाले आहे."),
                "Cancel order after explicit customer confirmation.", null
            );
        } else if ("reject_cancel".equals(req.explicitAction())) {
            analysis = new AiTurnAnalysis(
                analysis.provider(), analysis.detectedLanguage(), "reject_cancel", 1.0, null, null,
                aiService.localize(analysis.detectedLanguage(),
                    "Great! We will keep order " + orderId + " active. Would you like to reschedule delivery?",
                    "ठीक है! हम ऑर्डर " + orderId + " रद्द नहीं करेंगे। क्या आप इसे दोबारा शेड्यूल करना चाहेंगे?",
                    "ठीक आहे! आम्ही ऑर्डर " + orderId + " रद्द करणार नाही. तुम्हाला डिलिव्हरी पुन्हा शेड्यूल करायची आहे का?"),
                "Customer rejected cancellation; keep active.", null
            );
        } else if ("human_support".equals(req.explicitAction())) {
            analysis = new AiTurnAnalysis(
                analysis.provider(), analysis.detectedLanguage(), "human_support", 1.0, null, null,
                analysis.replyMessage(), analysis.recommendation(), "Customer clicked Human Support button in chat."
            );
        } else if ("confirm_order".equals(req.explicitAction())) {
            analysis = new AiTurnAnalysis(
                analysis.provider(), analysis.detectedLanguage(), "confirm_order", 1.0, null, null,
                analysis.replyMessage(), analysis.recommendation(), null
            );
        }

        String previousIntent = ndr.getLastIntent();
        custMsg.setIntent(analysis.intent());
        custMsg.setLanguage(analysis.detectedLanguage());
        messageRepository.save(custMsg);

        ndr.setDetectedLanguage(analysis.detectedLanguage());
        ndr.setLastIntent(analysis.intent());
        ndr.setConfidence(analysis.confidence());
        ndr.setCustomerLastReply(messageText);
        ndr.setRecommendation(analysis.recommendation());
        ndr.setAiStage("intent_determined");
        ndr.setUpdatedAt(Instant.now());
        ndrCaseRepository.save(ndr);

        // Steps 11-14: Validate action, execute backend tool, update TMS, save audit logs / escalate
        List<ToolResult> toolsExecuted = new ArrayList<>();
        boolean awaitingConfirmation = false;
        String finalReply = analysis.replyMessage();

        switch (analysis.intent()) {
            case "reschedule" -> {
                String targetDate = (analysis.extractedDate() != null && !analysis.extractedDate().isBlank())
                    ? analysis.extractedDate()
                    : LocalDate.now().plusDays(1).toString();
                ToolResult res = toolExecutor.rescheduleDelivery(orderId, targetDate, analysis.provider());
                toolsExecuted.add(res);
                if (!res.success()) finalReply = res.message();
            }
            case "update_address" -> {
                if (analysis.extractedAddress() != null && !analysis.extractedAddress().isBlank()) {
                    ToolResult res = toolExecutor.updateDeliveryAddress(orderId, analysis.extractedAddress(), analysis.provider());
                    toolsExecuted.add(res);
                    if (!res.success()) finalReply = res.message();
                } else {
                    ndr.setStatus("awaiting_customer");
                    ndr.setAiStage("awaiting_reply");
                    ndr.setUpdatedAt(Instant.now());
                    ndrCaseRepository.save(ndr);
                }
            }
            case "confirm_order" -> {
                ToolResult res = toolExecutor.confirmDelivery(orderId, analysis.provider());
                toolsExecuted.add(res);
                if (!res.success()) finalReply = res.message();
            }
            case "cancel_request" -> {
                awaitingConfirmation = true;
                ndr.setStatus("awaiting_confirmation");
                ndr.setAiStage("awaiting_confirmation");
                ndr.setPendingAction("cancel_order");
                ndr.setPendingPayload(jsonUtils.toJson(Map.of("requestedAt", Instant.now().toString(), "customerMessage", messageText)));
                ndr.setUpdatedAt(Instant.now());
                ndrCaseRepository.save(ndr);

                conv.setState("awaiting_confirmation");
                conv.setUpdatedAt(Instant.now());
                conversationRepository.save(conv);

                auditService.writeAuditLog("ndr_case", ndr.getId(), orderId, "ai_agent",
                    "CANCELLATION_CONFIRMATION_REQUESTED", Map.of("customerMessage", messageText));
            }
            case "confirm_cancel" -> {
                boolean wasPending = "cancel_order".equals(ndr.getPendingAction()) || "confirm_cancel".equals(req.explicitAction());
                ToolResult res = toolExecutor.cancelOrder(orderId, wasPending, messageText, analysis.provider());
                toolsExecuted.add(res);
                if (!res.success()) {
                    awaitingConfirmation = true;
                    finalReply = aiService.localize(analysis.detectedLanguage(),
                        "Before cancelling order " + orderId + ", please explicitly confirm by replying \"YES CANCEL\".",
                        "ऑर्डर रद्द करने से पहले कृपया स्पष्ट रूप से \"YES CANCEL\" लिखकर पुष्टि करें।",
                        "ऑर्डर रद्द करण्यापूर्वी कृपया स्पष्टपणे \"YES CANCEL\" लिहून खात्री करा.");
                }
            }
            case "reject_cancel" -> {
                ndr.setStatus("awaiting_customer");
                ndr.setAiStage("awaiting_reply");
                ndr.setPendingAction(null);
                ndr.setPendingPayload(null);
                ndr.setUpdatedAt(Instant.now());
                ndrCaseRepository.save(ndr);

                conv.setState("open");
                conv.setUpdatedAt(Instant.now());
                conversationRepository.save(conv);
            }
            case "human_support" -> {
                ToolResult res = toolExecutor.escalateToHuman(orderId,
                    analysis.escalateReason() != null ? analysis.escalateReason() : "Customer requested human support",
                    analysis.provider());
                toolsExecuted.add(res);
            }
            default -> {
                if ("unknown".equals(analysis.intent()) && "unknown".equals(previousIntent)) {
                    ToolResult res = toolExecutor.escalateToHuman(orderId,
                        "Multiple unclear replies; escalated for human review.", analysis.provider());
                    toolsExecuted.add(res);
                    finalReply = aiService.localize(analysis.detectedLanguage(),
                        "I'm escalating order " + orderId + " to a human operator so we can resolve it quickly for you.",
                        "मैं आपकी सहायता के लिए इसे अपनी सपोर्ट टीम को ट्रांसफर कर रहा हूँ। हमारे ऑपरेटर जल्द संपर्क करेंगे।",
                        "तुम्हाला योग्य मदत मिळावी म्हणून मी ही केस आमच्या सपोर्ट टीमकडे पाठवत आहे. आमचे ऑपरेटर लवकरच संपर्क करतील.");
                } else {
                    ndr.setStatus("awaiting_customer");
                    ndr.setAiStage("awaiting_reply");
                    ndr.setUpdatedAt(Instant.now());
                    ndrCaseRepository.save(ndr);
                }
            }
        }

        // Send AI response message into permanent conversation history
        ToolResult sendRes = toolExecutor.sendCustomerMessage(orderId, finalReply, analysis.detectedLanguage(), analysis.intent(), analysis.provider());
        toolsExecuted.add(sendRes);

        NdrCase updatedCase = ndrCaseRepository.findByOrderId(orderId).orElse(ndr);
        OrderEntity updatedOrder = orderRepository.findById(orderId).orElse(order);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("orderId", orderId);
        result.put("provider", analysis.provider());
        result.put("detectedLanguage", analysis.detectedLanguage());
        result.put("intent", analysis.intent());
        result.put("confidence", analysis.confidence());
        result.put("aiReply", finalReply);
        result.put("awaitingConfirmation", awaitingConfirmation);
        result.put("toolsExecuted", toolsExecuted);
        result.put("caseStatus", updatedCase.getStatus());
        result.put("tmsStatus", updatedOrder.getTmsStatus());
        return result;
    }

    private OrderContext toOrderContext(OrderEntity order, Customer customer, NdrCase ndr, String language) {
        return new OrderContext(
            order.getId(),
            customer.getName(),
            order.getBrandName(),
            order.getProductName(),
            order.getCodAmount(),
            order.getShippingAddress(),
            order.getCity(),
            order.getPincode(),
            ndr.getReason(),
            ndr.getRawReason(),
            language != null ? language : "en",
            "cancel_order".equals(ndr.getPendingAction())
        );
    }
}

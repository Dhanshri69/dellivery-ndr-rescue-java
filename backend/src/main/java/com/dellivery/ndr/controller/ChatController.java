package com.dellivery.ndr.controller;

import com.dellivery.ndr.ai.AgentWorkflowService;
import com.dellivery.ndr.dto.ChatMessageRequest;
import com.dellivery.ndr.entity.Conversation;
import com.dellivery.ndr.entity.Customer;
import com.dellivery.ndr.entity.Message;
import com.dellivery.ndr.entity.NdrCase;
import com.dellivery.ndr.exception.ApiException;
import com.dellivery.ndr.exception.ResourceNotFoundException;
import com.dellivery.ndr.mapper.EntityMapper;
import com.dellivery.ndr.repository.AgentActionRepository;
import com.dellivery.ndr.repository.ConversationRepository;
import com.dellivery.ndr.repository.CustomerRepository;
import com.dellivery.ndr.repository.MessageRepository;
import com.dellivery.ndr.repository.NdrCaseRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/chat")
@Tag(name = "Customer Chat", description = "Dellivery Assist WhatsApp-style multilingual chat API")
public class ChatController {

    private final ConversationRepository conversationRepository;
    private final NdrCaseRepository ndrCaseRepository;
    private final CustomerRepository customerRepository;
    private final MessageRepository messageRepository;
    private final AgentActionRepository actionRepository;
    private final AgentWorkflowService workflowService;
    private final EntityMapper mapper;

    public ChatController(
        ConversationRepository conversationRepository,
        NdrCaseRepository ndrCaseRepository,
        CustomerRepository customerRepository,
        MessageRepository messageRepository,
        AgentActionRepository actionRepository,
        AgentWorkflowService workflowService,
        EntityMapper mapper
    ) {
        this.conversationRepository = conversationRepository;
        this.ndrCaseRepository = ndrCaseRepository;
        this.customerRepository = customerRepository;
        this.messageRepository = messageRepository;
        this.actionRepository = actionRepository;
        this.workflowService = workflowService;
        this.mapper = mapper;
    }

    @GetMapping("/conversations")
    @Transactional(readOnly = true)
    @Operation(summary = "List all customer conversation threads")
    public Map<String, Object> listConversations() {
        List<Conversation> list = conversationRepository.findAllDetailedOrderByLatest();
        List<Map<String, Object>> payload = list.stream().map(cv -> {
            String lastBody = messageRepository.findTopByConversationIdOrderByCreatedAtDesc(cv.getId())
                .map(Message::getBody).orElse(null);
            return mapper.toConversationSummaryMap(cv, lastBody);
        }).toList();
        return Map.of("conversations", payload);
    }

    @GetMapping("/{orderId}")
    @Transactional(readOnly = true)
    @Operation(summary = "Fetch full conversation history and order context")
    public Map<String, Object> getChat(@PathVariable String orderId) {
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Conversation for order " + orderId + " not found."));
        String actualOrderId = ndr.getOrder().getId();
        Conversation conv = conversationRepository.findByOrderId(actualOrderId).orElse(null);

        Map<String, Object> convMap = null;
        if (conv != null) {
            String lastBody = messageRepository.findTopByConversationIdOrderByCreatedAtDesc(conv.getId())
                .map(Message::getBody).orElse(null);
            convMap = mapper.toConversationSummaryMap(conv, lastBody);
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("order", mapper.toNdrCaseMap(ndr, null));
        res.put("conversation", convMap);
        res.put("messages", messageRepository.findByOrderIdOrderByCreatedAtAsc(actualOrderId)
            .stream().map(mapper::toMessageMap).toList());
        res.put("actions", actionRepository.findByOrderIdOrderByCreatedAtDesc(actualOrderId)
            .stream().limit(20).map(a -> mapper.toAgentActionMap(a, false)).toList());
        return res;
    }

    @PostMapping("/message")
    @Operation(summary = "Process customer reply, detect EN/HI/MR intent, execute backend tools")
    public Map<String, Object> sendMessage(@Valid @RequestBody ChatMessageRequest req) {
        return workflowService.processCustomerMessage(req);
    }

    @PostMapping("/{orderId}/language")
    @Transactional
    @Operation(summary = "Switch preferred conversation language (en / hi / mr)")
    public Map<String, Object> setLanguage(@PathVariable String orderId, @RequestBody Map<String, Object> body) {
        String lang = body.get("language") != null ? String.valueOf(body.get("language")) : "";
        if (!List.of("en", "hi", "mr").contains(lang)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Language must be one of: en, hi, mr.");
        }
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(orderId)
            .orElseThrow(() -> new ResourceNotFoundException("Order " + orderId + " not found."));
        Instant now = Instant.now();

        ndr.setDetectedLanguage(lang);
        ndr.setUpdatedAt(now);
        ndrCaseRepository.save(ndr);

        conversationRepository.findByOrderId(ndr.getOrder().getId()).ifPresent(cv -> {
            cv.setLanguage(lang);
            cv.setUpdatedAt(now);
            conversationRepository.save(cv);
        });

        Customer cust = ndr.getCustomer();
        cust.setPreferredLanguage(lang);
        cust.setUpdatedAt(now);
        customerRepository.save(cust);

        return Map.of("success", true, "orderId", ndr.getOrder().getId(), "language", lang);
    }
}

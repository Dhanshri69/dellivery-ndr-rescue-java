package com.dellivery.ndr.controller;

import com.dellivery.ndr.ai.AgentToolExecutor;
import com.dellivery.ndr.ai.AgentWorkflowService;
import com.dellivery.ndr.audit.AuditService;
import com.dellivery.ndr.dto.AuthUserDto;
import com.dellivery.ndr.dto.NdrWebhookRequest;
import com.dellivery.ndr.dto.StatusUpdateRequest;
import com.dellivery.ndr.dto.ToolResult;
import com.dellivery.ndr.entity.NdrCase;
import com.dellivery.ndr.entity.OrderEntity;
import com.dellivery.ndr.exception.ApiException;
import com.dellivery.ndr.exception.ResourceNotFoundException;
import com.dellivery.ndr.mapper.EntityMapper;
import com.dellivery.ndr.repository.AgentActionRepository;
import com.dellivery.ndr.repository.AuditLogRepository;
import com.dellivery.ndr.repository.DeliveryAttemptRepository;
import com.dellivery.ndr.repository.MessageRepository;
import com.dellivery.ndr.repository.NdrCaseRepository;
import com.dellivery.ndr.repository.OrderRepository;
import com.dellivery.ndr.repository.WebhookRepository;
import com.dellivery.ndr.service.PilotImportService;
import com.dellivery.ndr.tms.TmsService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ndr")
@Tag(name = "NDR Management", description = "NDR cases, TMS webhooks, retry, escalation, and CSV/JSON import")
public class NdrController {

    private final TmsService tmsService;
    private final AgentWorkflowService workflowService;
    private final AgentToolExecutor toolExecutor;
    private final PilotImportService importService;
    private final NdrCaseRepository ndrCaseRepository;
    private final OrderRepository orderRepository;
    private final DeliveryAttemptRepository attemptRepository;
    private final AgentActionRepository actionRepository;
    private final MessageRepository messageRepository;
    private final AuditLogRepository auditLogRepository;
    private final WebhookRepository webhookRepository;
    private final AuditService auditService;
    private final EntityMapper mapper;
    private final ObjectMapper objectMapper;
    private final String webhookSecret;
    private final boolean requireWebhookSecret;

    public NdrController(
        TmsService tmsService,
        AgentWorkflowService workflowService,
        AgentToolExecutor toolExecutor,
        PilotImportService importService,
        NdrCaseRepository ndrCaseRepository,
        OrderRepository orderRepository,
        DeliveryAttemptRepository attemptRepository,
        AgentActionRepository actionRepository,
        MessageRepository messageRepository,
        AuditLogRepository auditLogRepository,
        WebhookRepository webhookRepository,
        AuditService auditService,
        EntityMapper mapper,
        ObjectMapper objectMapper,
        @Value("${app.tms.webhook-secret:dellivery-tms-demo-secret}") String webhookSecret,
        @Value("${app.tms.webhook-require-secret:false}") boolean requireWebhookSecret
    ) {
        this.tmsService = tmsService;
        this.workflowService = workflowService;
        this.toolExecutor = toolExecutor;
        this.importService = importService;
        this.ndrCaseRepository = ndrCaseRepository;
        this.orderRepository = orderRepository;
        this.attemptRepository = attemptRepository;
        this.actionRepository = actionRepository;
        this.messageRepository = messageRepository;
        this.auditLogRepository = auditLogRepository;
        this.webhookRepository = webhookRepository;
        this.auditService = auditService;
        this.mapper = mapper;
        this.objectMapper = objectMapper;
        this.webhookSecret = webhookSecret;
        this.requireWebhookSecret = requireWebhookSecret;
    }

    @PostMapping("/webhook")
    @Operation(summary = "Ingest TMS NDR event with idempotency protection")
    public ResponseEntity<Map<String, Object>> webhook(
        @RequestHeader(value = "X-TMS-Webhook-Secret", required = false) String suppliedSecret,
        @Valid @RequestBody NdrWebhookRequest request
    ) {
        if (requireWebhookSecret && (suppliedSecret == null || !webhookSecret.equals(suppliedSecret))) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid TMS webhook secret.", "INVALID_WEBHOOK_SECRET");
        }

        TmsService.WebhookIngestResult result = tmsService.ingestNdrWebhook(request);
        Map<String, Object> aiSummary = null;
        boolean aiTriggered = false;

        if (!result.duplicate() && Boolean.TRUE.equals(request.getAutoTriggerAi())) {
            try {
                Map<String, Object> aiRes = workflowService.triggerAgentForOrder(result.orderId(), null, "auto_webhook_agent");
                aiTriggered = true;
                aiSummary = Map.of(
                    "provider", aiRes.get("provider"),
                    "language", aiRes.get("language"),
                    "stage", aiRes.get("stage")
                );
            } catch (Exception ignored) {
                // Keep webhook accepted even if auto-AI step fails
            }
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("duplicate", result.duplicate());
        body.put("eventId", result.eventId());
        body.put("orderId", result.orderId());
        body.put("ndrCaseId", result.ndrCaseId());
        body.put("reason", result.reason());
        body.put("language", result.language());
        body.put("message", result.message());
        body.put("aiTriggered", aiTriggered);
        body.put("aiSummary", aiSummary);

        return ResponseEntity.status(result.duplicate() ? HttpStatus.OK : HttpStatus.CREATED).body(body);
    }

    @GetMapping
    @Transactional(readOnly = true)
    @Operation(summary = "List, search, and filter NDR cases")
    public Map<String, Object> listCases(
        @RequestParam(required = false) String search,
        @RequestParam(required = false) String reason,
        @RequestParam(required = false) String status,
        @RequestParam(required = false) String language
    ) {
        String s = (search != null && !search.isBlank()) ? search.trim() : null;
        String r = (reason != null && !reason.isBlank() && !"all".equals(reason)) ? reason.trim() : null;
        String st = (status != null && !status.isBlank() && !"all".equals(status)) ? status.trim() : null;
        String l = (language != null && !language.isBlank() && !"all".equals(language)) ? language.trim() : null;

        List<NdrCase> cases = ndrCaseRepository.searchCases(s, r, st, l);
        List<Map<String, Object>> payload = cases.stream()
            .map(n -> mapper.toNdrCaseMap(n, messageRepository.countByOrderId(n.getOrder().getId())))
            .toList();

        return Map.of("cases", payload, "total", payload.size());
    }

    @GetMapping("/webhooks/recent")
    @Transactional(readOnly = true)
    @Operation(summary = "Fetch recent TMS webhook events")
    public Map<String, Object> recentWebhooks() {
        List<Map<String, Object>> events = webhookRepository
            .findAllByOrderByCreatedAtDesc(PageRequest.of(0, 30))
            .stream()
            .map(mapper::toWebhookMap)
            .toList();
        return Map.of("events", events);
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    @Operation(summary = "Inspect full NDR case detail, attempts, tool logs, and audit history")
    public Map<String, Object> getCaseDetail(@PathVariable String id) {
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(id)
            .orElseThrow(() -> new ResourceNotFoundException("NDR case " + id + " not found."));
        String orderId = ndr.getOrder().getId();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("case", mapper.toNdrCaseMap(ndr, messageRepository.countByOrderId(orderId)));
        res.put("deliveryAttempts", attemptRepository.findByOrderIdOrderByAttemptNumberDesc(orderId)
            .stream().map(mapper::toDeliveryAttemptMap).toList());
        res.put("agentActions", actionRepository.findByOrderIdOrderByCreatedAtDesc(orderId)
            .stream().map(a -> mapper.toAgentActionMap(a, false)).toList());
        res.put("messages", messageRepository.findByOrderIdOrderByCreatedAtAsc(orderId)
            .stream().map(mapper::toMessageMap).toList());
        res.put("auditLogs", auditLogRepository.findByOrderIdOrderByCreatedAtDesc(orderId, PageRequest.of(0, 40))
            .stream().map(mapper::toAuditLogMap).toList());
        return res;
    }

    @PostMapping("/{id}/retry")
    @Operation(summary = "Trigger or retry AI recovery outreach for an NDR case")
    public Map<String, Object> retry(
        @PathVariable String id,
        @RequestBody(required = false) Map<String, Object> body
    ) {
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(id)
            .orElseThrow(() -> new ResourceNotFoundException("NDR case " + id + " not found."));
        String lang = body != null && body.get("language") != null ? String.valueOf(body.get("language")) : null;
        if (lang != null && !List.of("en", "hi", "mr").contains(lang)) {
            lang = null;
        }
        return workflowService.triggerAgentForOrder(ndr.getOrder().getId(), lang, currentActor("operator_manual_retry"));
    }

    @PatchMapping("/{id}/status")
    @Transactional
    @Operation(summary = "Manually update NDR case status and synchronize TMS")
    public Map<String, Object> updateStatus(@PathVariable String id, @Valid @RequestBody StatusUpdateRequest req) {
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(id)
            .orElseThrow(() -> new ResourceNotFoundException("NDR case " + id + " not found."));
        String previous = ndr.getStatus();
        Instant now = Instant.now();

        ndr.setStatus(req.status());
        if ("recovered".equals(req.status())) {
            ndr.setRecoveredAt(now);
        }
        ndr.setUpdatedAt(now);
        ndrCaseRepository.save(ndr);

        OrderEntity order = ndr.getOrder();
        if ("recovered".equals(req.status())) {
            order.setTmsStatus("RESCHEDULED");
            order.setUpdatedAt(now);
            orderRepository.save(order);
        } else if ("rto_initiated".equals(req.status())) {
            order.setTmsStatus("RTO_INITIATED");
            order.setUpdatedAt(now);
            orderRepository.save(order);
        } else if ("cancelled".equals(req.status())) {
            order.setTmsStatus("CANCELLED");
            order.setUpdatedAt(now);
            orderRepository.save(order);
        }

        Map<String, Object> details = new LinkedHashMap<>();
        details.put("previousStatus", previous);
        details.put("newStatus", req.status());
        details.put("note", req.note());
        auditService.writeAuditLog("ndr_case", ndr.getId(), order.getId(), currentActor("operator"),
            "STATUS_UPDATED_MANUALLY", details);

        return Map.of("success", true, "caseId", ndr.getId(), "orderId", order.getId(), "status", req.status());
    }

    @PostMapping("/{id}/escalate")
    @Operation(summary = "Escalate NDR case to human operator queue")
    public ToolResult escalate(@PathVariable String id, @RequestBody(required = false) Map<String, Object> body) {
        NdrCase ndr = ndrCaseRepository.findDetailedByIdOrOrderId(id)
            .orElseThrow(() -> new ResourceNotFoundException("NDR case " + id + " not found."));
        String reason = (body != null && body.get("reason") != null)
            ? String.valueOf(body.get("reason"))
            : "Escalated manually by operator from console.";
        return toolExecutor.escalateToHuman(ndr.getOrder().getId(), reason, "operator");
    }

    @PostMapping("/import")
    @SuppressWarnings("unchecked")
    @Operation(summary = "Import CSV or JSON pilot dataset with automatic column mapping")
    public ResponseEntity<Map<String, Object>> importPilot(@RequestBody Map<String, Object> body) {
        String format = body.get("format") != null ? String.valueOf(body.get("format")).toLowerCase() : null;
        String content = body.get("content") != null ? String.valueOf(body.get("content")) : null;
        Object rowsObj = body.get("rows");

        List<Map<String, Object>> parsedRows;
        try {
            if (rowsObj instanceof List<?> list) {
                parsedRows = (List<Map<String, Object>>) list;
            } else if (content != null && !content.isBlank()) {
                String trimmed = content.trim();
                if ("json".equals(format) || trimmed.startsWith("[") || trimmed.startsWith("{")) {
                    if (trimmed.startsWith("[")) {
                        parsedRows = objectMapper.readValue(trimmed, new TypeReference<List<Map<String, Object>>>() {});
                    } else {
                        Map<String, Object> single = objectMapper.readValue(trimmed, new TypeReference<Map<String, Object>>() {});
                        parsedRows = List.of(single);
                    }
                } else {
                    parsedRows = importService.parseCsv(content);
                }
            } else {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Provide either a CSV/JSON `content` string or a `rows` array.");
            }
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Could not parse pilot dataset: " + ex.getMessage());
        }

        if (parsedRows.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Dataset contains no data rows to import.");
        }
        if (parsedRows.size() > 500) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Maximum 500 rows per import batch in demo mode.");
        }

        return ResponseEntity.status(HttpStatus.CREATED).body(importService.importDataset(parsedRows));
    }

    private String currentActor(String fallback) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthUserDto user) {
            return user.email();
        }
        return fallback;
    }
}

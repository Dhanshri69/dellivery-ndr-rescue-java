package com.dellivery.ndr.controller;

import com.dellivery.ndr.ai.AgentWorkflowService;
import com.dellivery.ndr.ai.AiModels.AiStatusDto;
import com.dellivery.ndr.ai.AiService;
import com.dellivery.ndr.dto.AgentProcessRequest;
import com.dellivery.ndr.dto.AuthUserDto;
import com.dellivery.ndr.entity.AgentAction;
import com.dellivery.ndr.mapper.EntityMapper;
import com.dellivery.ndr.repository.AgentActionRepository;
import com.dellivery.ndr.repository.NdrCaseRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/agent")
@Tag(name = "AI Agent", description = "14-step stateful multilingual AI recovery workflow & tool logs")
public class AgentController {

    private final AgentWorkflowService workflowService;
    private final AiService aiService;
    private final NdrCaseRepository ndrCaseRepository;
    private final AgentActionRepository actionRepository;
    private final EntityMapper mapper;

    public AgentController(
        AgentWorkflowService workflowService,
        AiService aiService,
        NdrCaseRepository ndrCaseRepository,
        AgentActionRepository actionRepository,
        EntityMapper mapper
    ) {
        this.workflowService = workflowService;
        this.aiService = aiService;
        this.ndrCaseRepository = ndrCaseRepository;
        this.actionRepository = actionRepository;
        this.mapper = mapper;
    }

    @PostMapping("/process")
    @Operation(summary = "Trigger the 14-step stateful AI recovery agent for an order")
    public Map<String, Object> process(@Valid @RequestBody AgentProcessRequest req) {
        String actor = "ai_console";
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthUserDto user) {
            actor = user.email();
        }
        return workflowService.triggerAgentForOrder(req.orderId().trim(), req.language(), actor);
    }

    @GetMapping("/status")
    @Operation(summary = "Get active AI provider status (Gemini vs Fallback)")
    public AiStatusDto status() {
        return aiService.getStatus();
    }

    @GetMapping("/actions")
    @Transactional(readOnly = true)
    @Operation(summary = "Query AI tool execution logs")
    public Map<String, Object> actions(
        @RequestParam(required = false) String orderId,
        @RequestParam(defaultValue = "60") int limit
    ) {
        int safeLimit = Math.min(200, Math.max(10, limit));
        var pageable = PageRequest.of(0, safeLimit);
        List<AgentAction> list = (orderId != null && !orderId.isBlank())
            ? actionRepository.findDetailedByOrderId(orderId.trim(), pageable)
            : actionRepository.findRecentDetailed(pageable);
        return Map.of("actions", list.stream().map(a -> mapper.toAgentActionMap(a, true)).toList());
    }

    @GetMapping("/activity")
    @Transactional(readOnly = true)
    @Operation(summary = "Live AI Agent Console activity snapshot")
    public Map<String, Object> activity() {
        List<Map<String, Object>> activeCases = ndrCaseRepository.findAllDetailedOrderByUpdatedAtDesc()
            .stream().limit(30).map(n -> mapper.toNdrCaseMap(n, null)).toList();
        List<Map<String, Object>> recentActions = actionRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(0, 30))
            .stream().map(a -> mapper.toAgentActionMap(a, false)).toList();

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("ai", aiService.getStatus());
        res.put("totalToolExecutions", actionRepository.count());
        res.put("cases", activeCases);
        res.put("recentActions", recentActions);
        return res;
    }
}

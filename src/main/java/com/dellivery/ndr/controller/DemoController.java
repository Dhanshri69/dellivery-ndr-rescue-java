package com.dellivery.ndr.controller;

import com.dellivery.ndr.ai.AgentWorkflowService;
import com.dellivery.ndr.audit.AuditService;
import com.dellivery.ndr.dto.AuthUserDto;
import com.dellivery.ndr.dto.NdrWebhookRequest;
import com.dellivery.ndr.service.DemoDataService;
import com.dellivery.ndr.tms.TmsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/demo")
@Tag(name = "Demo Controls", description = "Live NDR simulation and dataset reset")
public class DemoController {

    private record DemoTemplate(
        String customerName,
        String customerPhone,
        String preferredLanguage,
        String brandName,
        String productName,
        int codAmount,
        String shippingAddress,
        String city,
        String state,
        String pincode,
        String reason
    ) {}

    private final TmsService tmsService;
    private final AgentWorkflowService workflowService;
    private final DemoDataService demoDataService;
    private final AuditService auditService;

    public DemoController(
        TmsService tmsService,
        AgentWorkflowService workflowService,
        DemoDataService demoDataService,
        AuditService auditService
    ) {
        this.tmsService = tmsService;
        this.workflowService = workflowService;
        this.demoDataService = demoDataService;
        this.auditService = auditService;
    }

    @PostMapping("/simulate-ndr")
    @Operation(summary = "Generate a live NDR webhook event and optionally trigger AI outreach")
    public ResponseEntity<Map<String, Object>> simulateNdr(@RequestBody(required = false) Map<String, Object> body) {
        int suffix = 1100 + ThreadLocalRandom.current().nextInt(8800);
        List<DemoTemplate> templates = List.of(
            new DemoTemplate(
                "Tanvi Joshi",
                "+919820" + suffix,
                "mr",
                "AyurGlow Skincare",
                "Rosehip Glow Oil (30ml)",
                1149,
                "Flat 301, Sahyadri Apt, Baner Road, Pune",
                "Pune",
                "Maharashtra",
                "411045",
                "CNEE_NOT_HOME - Door locked during delivery window"
            ),
            new DemoTemplate(
                "Arvind Mishra",
                "+919811" + suffix,
                "hi",
                "VedaFit Nutrition",
                "Ashwagandha Recovery Pack",
                1399,
                "House 29, Sector 14, Near Metro Station, Gurugram",
                "Gurugram",
                "Haryana",
                "122001",
                "INCOMPLETE_ADDR - Tower/landmark missing"
            ),
            new DemoTemplate(
                "Karthik Reddy",
                "+919848" + suffix,
                "en",
                "Deccan Brew Co",
                "Artisan Espresso Roast (500g)",
                899,
                "Plot 54, Jubilee Hills Road 36, Hyderabad",
                "Hyderabad",
                "Telangana",
                "500033",
                "PHONE_NOT_ANSWERED - 2 attempts unanswered"
            )
        );

        String requestedLang = body != null && body.get("language") != null ? String.valueOf(body.get("language")) : null;
        DemoTemplate chosen = templates.stream()
            .filter(t -> t.preferredLanguage().equals(requestedLang))
            .findFirst()
            .orElse(templates.get(ThreadLocalRandom.current().nextInt(templates.size())));

        String orderId = "DLV-" + suffix;
        NdrWebhookRequest req = new NdrWebhookRequest();
        req.setEventId("sim-" + System.currentTimeMillis() + "-" + suffix);
        req.setOrderId(orderId);
        req.setCustomerName(chosen.customerName());
        req.setCustomerPhone(chosen.customerPhone());
        req.setPreferredLanguage(chosen.preferredLanguage());
        req.setBrandName(chosen.brandName());
        req.setProductName(chosen.productName());
        req.setCodAmount(BigDecimal.valueOf(chosen.codAmount()));
        req.setShippingAddress(chosen.shippingAddress());
        req.setCity(chosen.city());
        req.setState(chosen.state());
        req.setPincode(chosen.pincode());
        req.setReason(chosen.reason());
        req.setIsDemo(true);

        TmsService.WebhookIngestResult event = tmsService.ingestNdrWebhook(req);

        boolean autoTrigger = body == null || !Boolean.FALSE.equals(body.get("autoTriggerAi"));
        Map<String, Object> aiResult = null;
        if (autoTrigger) {
            aiResult = workflowService.triggerAgentForOrder(orderId, null, "demo_simulator");
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("event", event);
        res.put("aiResult", aiResult);
        return ResponseEntity.status(HttpStatus.CREATED).body(res);
    }

    @PostMapping("/reset")
    @Operation(summary = "Reset demo dataset back to initial seed state (JWT-protected)")
    public Map<String, Object> reset() {
        Map<String, Integer> result = demoDataService.seedDemoData(true);
        String actor = "operator";
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthUserDto user) {
            actor = user.email();
        }
        auditService.writeAuditLog("settings", "demo-reset", null, actor, "DEMO_DATA_RESET",
            Map.of("seededOrders", result.get("seededOrders"), "seededCases", result.get("seededCases")));

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("success", true);
        res.put("seededOrders", result.get("seededOrders"));
        res.put("seededCases", result.get("seededCases"));
        return res;
    }
}

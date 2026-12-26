package com.dellivery.ndr.controller;

import com.dellivery.ndr.service.AnalyticsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/analytics")
@Tag(name = "Analytics", description = "Database-driven KPIs, ROI simulator, trends, and audit trail")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping
    @Operation(summary = "Compute live analytics and ROI savings (optional rtoCost 150-200 INR)")
    public Map<String, Object> analytics(@RequestParam(required = false) Integer rtoCost) {
        return analyticsService.getAnalytics(rtoCost);
    }

    @GetMapping("/audit-logs")
    @Operation(summary = "Fetch system audit trail")
    public Map<String, Object> auditLogs(
        @RequestParam(required = false) String orderId,
        @RequestParam(defaultValue = "60") int limit
    ) {
        return Map.of("logs", analyticsService.getAuditLogs(orderId, limit));
    }
}

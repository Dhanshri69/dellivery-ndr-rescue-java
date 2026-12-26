package com.dellivery.ndr.controller;

import com.dellivery.ndr.ai.AiService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/health")
@Tag(name = "Health", description = "Service & AI provider health status")
public class HealthController {

    private final AiService aiService;

    public HealthController(AiService aiService) {
        this.aiService = aiService;
    }

    @GetMapping
    @Operation(summary = "Check API health and active AI engine")
    public Map<String, Object> health() {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("status", "ok");
        res.put("service", "dellivery-ndr-rescue-api");
        res.put("runtime", "java-21-spring-boot-3");
        res.put("timestamp", Instant.now().toString());
        res.put("ai", aiService.getStatus());
        return res;
    }
}

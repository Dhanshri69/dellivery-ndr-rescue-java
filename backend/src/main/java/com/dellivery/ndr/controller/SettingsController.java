package com.dellivery.ndr.controller;

import com.dellivery.ndr.dto.AuthUserDto;
import com.dellivery.ndr.service.SettingsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings")
@Tag(name = "Settings & Integrations", description = "Platform config, ROI bounds, and integration ping tests")
public class SettingsController {

    private final SettingsService settingsService;

    public SettingsController(SettingsService settingsService) {
        this.settingsService = settingsService;
    }

    @GetMapping
    @Operation(summary = "Fetch platform configuration, AI engine status, and integrations")
    public Map<String, Object> getSettings() {
        return settingsService.getSettingsPayload();
    }

    @PatchMapping
    @Operation(summary = "Update settings (JWT-protected; enforces ₹150–₹200 RTO cost)")
    public Map<String, Object> updateSettings(@RequestBody Map<String, Object> updates) {
        return settingsService.updateSettings(updates, currentActor("operator"));
    }

    @PostMapping("/integrations/{id}/test")
    @Operation(summary = "Run connectivity ping test on an integration")
    public Map<String, Object> testIntegration(@PathVariable String id) {
        return settingsService.testIntegration(id, currentActor("operator"));
    }

    private String currentActor(String fallback) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthUserDto user) {
            return user.email();
        }
        return fallback;
    }
}

package com.dellivery.ndr.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record AgentProcessRequest(
    @NotBlank(message = "Provide a valid `orderId`.")
    String orderId,

    @Pattern(regexp = "^(en|hi|mr)$", message = "Language must be en, hi, or mr.")
    String language
) {}

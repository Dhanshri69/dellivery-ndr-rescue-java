package com.dellivery.ndr.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record StatusUpdateRequest(
    @NotBlank(message = "Status is required.")
    @Pattern(
        regexp = "^(pending|ai_active|awaiting_customer|awaiting_confirmation|recovered|cancelled|escalated|rto_initiated)$",
        message = "Invalid NDR status value."
    )
    String status,
    String note
) {}

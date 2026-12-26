package com.dellivery.ndr.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record TmsStatusUpdateRequest(
    @NotBlank(message = "Status is required.")
    @Pattern(
        regexp = "^(IN_TRANSIT|NDR_OPEN|OUT_FOR_DELIVERY|RESCHEDULED|ADDRESS_UPDATED|DELIVERED|CANCELLED|RTO_INITIATED|HOLD_FOR_OPERATOR)$",
        message = "Invalid TMS status value."
    )
    String status,
    String note
) {}

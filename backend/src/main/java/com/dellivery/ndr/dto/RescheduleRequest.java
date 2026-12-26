package com.dellivery.ndr.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record RescheduleRequest(
    @NotBlank(message = "Date is required.")
    @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}$", message = "Provide a valid `date` in YYYY-MM-DD format.")
    String date
) {}

package com.dellivery.ndr.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record ChatMessageRequest(
    @NotBlank(message = "Order ID is required.")
    @Size(min = 2, max = 64)
    String orderId,

    @NotBlank(message = "Message body cannot be empty.")
    @Size(min = 1, max = 2000, message = "Message must be between 1 and 2000 characters.")
    String message,

    @Pattern(regexp = "^(en|hi|mr)$", message = "Language must be en, hi, or mr.")
    String language,

    @Pattern(regexp = "^\\d{4}-\\d{2}-\\d{2}$", message = "Use YYYY-MM-DD date format.")
    String explicitDate,

    @Size(min = 10, max = 500, message = "Address must be at least 10 characters.")
    String explicitAddress,

    @Pattern(regexp = "^(confirm_cancel|reject_cancel|request_cancel|human_support|confirm_order)$", message = "Invalid explicit action.")
    String explicitAction
) {}

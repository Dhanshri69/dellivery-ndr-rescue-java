package com.dellivery.ndr.ai;

import java.math.BigDecimal;
import java.util.List;

public final class AiModels {

    private AiModels() {}

    public record OrderContext(
        String orderId,
        String customerName,
        String brandName,
        String productName,
        BigDecimal codAmount,
        String shippingAddress,
        String city,
        String pincode,
        String reason,
        String rawReason,
        String language,
        boolean awaitingCancelConfirmation
    ) {}

    public record AiTurnAnalysis(
        String provider,
        String detectedLanguage,
        String intent,
        double confidence,
        String extractedDate,
        String extractedAddress,
        String replyMessage,
        String recommendation,
        String escalateReason
    ) {}

    public record AiStatusDto(
        String provider,
        boolean geminiConfigured,
        String model,
        List<String> supportedLanguages
    ) {}

    public record OutreachResult(
        String message,
        String provider
    ) {}
}

package com.dellivery.ndr;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.dellivery.ndr.ai.AiModels.AiTurnAnalysis;
import com.dellivery.ndr.ai.AiModels.OrderContext;
import com.dellivery.ndr.ai.MultilingualFallbackEngine;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

class MultilingualFallbackEngineTest {

    private final MultilingualFallbackEngine engine = new MultilingualFallbackEngine();

    private OrderContext sampleCtx(String lang, boolean awaitingCancel) {
        return new OrderContext(
            "DLV-9999", "Snehal Kulkarni", "AyurGlow", "Night Serum",
            BigDecimal.valueOf(1299), "Flat 10, FC Road, Pune", "Pune", "411004",
            "customer_unavailable", "Door locked", lang, awaitingCancel
        );
    }

    @Test
    void detectsEnglishHindiAndMarathiCorrectly() {
        assertEquals("mr", engine.detectLanguage("कृपया उद्या डिलिव्हरी पाठवा", "en"));
        assertEquals("hi", engine.detectLanguage("मुझे कल डिलीवरी चाहिए", "en"));
        assertEquals("en", engine.detectLanguage("Please deliver my order tomorrow evening", "mr"));
    }

    @Test
    void extractsRescheduleDateAndAddress() {
        assertNotNull(engine.extractDate("Please reschedule to tomorrow"));
        assertEquals("2026-12-30", engine.extractDate("Deliver on 2026-12-30 please"));
        String addr = engine.extractAddress("सही पता है: Plot 44, Vaishali Nagar Near Metro, Jaipur 302019");
        assertNotNull(addr);
        assertTrue(addr.contains("Vaishali Nagar"));
    }

    @Test
    void enforcesCancellationConfirmationGateInIntentDetection() {
        AiTurnAnalysis first = engine.analyzeReply("Cancel my order", sampleCtx("en", false), null);
        assertEquals("cancel_request", first.intent());

        AiTurnAnalysis second = engine.analyzeReply("YES CANCEL", sampleCtx("en", true), null);
        assertEquals("confirm_cancel", second.intent());

        AiTurnAnalysis reject = engine.analyzeReply("No keep order", sampleCtx("en", true), null);
        assertEquals("reject_cancel", reject.intent());
    }

    @Test
    void detectsHumanEscalationAndOrderConfirmation() {
        assertEquals("human_support", engine.analyzeReply("मुझे कस्टमर सपोर्ट से बात करनी है", sampleCtx("hi", false), null).intent());
        assertEquals("confirm_order", engine.analyzeReply("हो, मला ही ऑर्डर हवी आहे", sampleCtx("mr", false), null).intent());
    }
}

package com.dellivery.ndr.ai;

import com.dellivery.ndr.ai.AiModels.AiStatusDto;
import com.dellivery.ndr.ai.AiModels.AiTurnAnalysis;
import com.dellivery.ndr.ai.AiModels.OrderContext;
import com.dellivery.ndr.ai.AiModels.OutreachResult;
import com.dellivery.ndr.util.JsonUtils;
import com.fasterxml.jackson.databind.JsonNode;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class AiService {

    private final GeminiClient geminiClient;
    private final MultilingualFallbackEngine fallbackEngine;
    private final JsonUtils jsonUtils;

    public AiService(
        GeminiClient geminiClient,
        MultilingualFallbackEngine fallbackEngine,
        JsonUtils jsonUtils
    ) {
        this.geminiClient = geminiClient;
        this.fallbackEngine = fallbackEngine;
        this.jsonUtils = jsonUtils;
    }

    public AiStatusDto getStatus() {
        boolean configured = geminiClient.isConfigured();
        return new AiStatusDto(
            configured ? "gemini" : "fallback",
            configured,
            geminiClient.getModel(),
            List.of("en", "hi", "mr")
        );
    }

    public OutreachResult generateOutreachMessage(OrderContext ctx) {
        if (geminiClient.isConfigured()) {
            String langName = switch (ctx.language()) {
                case "hi" -> "Hindi (Devanagari)";
                case "mr" -> "Marathi (Devanagari)";
                default -> "English";
            };
            String prompt = """
                You are Dellivery NDR Rescue, an empathetic AI delivery recovery agent for an Indian D2C logistics platform.
                Generate ONE concise, WhatsApp-style customer outreach message strictly in %s.
                Order context:
                - Order ID: %s
                - Customer: %s
                - Brand: %s
                - Product: %s
                - Amount: ₹%s COD
                - Failure reason: %s (%s)
                Return JSON: {"message": "..."}
                """.formatted(
                langName, ctx.orderId(), ctx.customerName(), ctx.brandName(),
                ctx.productName(), ctx.codAmount(), ctx.reason(), ctx.rawReason()
            );
            JsonNode parsed = geminiClient.generateJson(prompt);
            if (parsed != null && parsed.hasNonNull("message")) {
                String msg = parsed.get("message").asText("").trim();
                if (msg.length() > 12) {
                    return new OutreachResult(msg, "gemini");
                }
            }
        }
        return new OutreachResult(fallbackEngine.generateOutreach(ctx), "fallback");
    }

    public AiTurnAnalysis analyzeCustomerReply(String text, OrderContext ctx, String explicitLanguage) {
        if (geminiClient.isConfigured()) {
            Map<String, Object> ctxMap = new LinkedHashMap<>();
            ctxMap.put("orderId", ctx.orderId());
            ctxMap.put("brand", ctx.brandName());
            ctxMap.put("product", ctx.productName());
            ctxMap.put("codAmount", ctx.codAmount());
            ctxMap.put("reason", ctx.reason());
            ctxMap.put("currentLanguage", ctx.language());
            ctxMap.put("awaitingCancelConfirmation", ctx.awaitingCancelConfirmation());
            ctxMap.put("todayIso", LocalDate.now().toString());

            String prompt = """
                You are Dellivery NDR Rescue, a multilingual AI logistics recovery agent.
                Analyze this customer reply and return strict JSON.
                Supported languages: "en" (English), "hi" (Hindi), "mr" (Marathi).
                Allowed intents: "reschedule", "update_address", "confirm_order", "cancel_request", "confirm_cancel", "reject_cancel", "human_support", "greeting", "unknown".
                Safety rule: If awaitingCancelConfirmation is false and the customer asks to cancel, intent MUST be "cancel_request" (NOT "confirm_cancel") and ask for explicit confirmation.
                Order context: %s
                Customer message: %s
                Respond ONLY with JSON:
                {
                  "detectedLanguage": "en|hi|mr",
                  "intent": "...",
                  "confidence": 0.0-1.0,
                  "extractedDate": "YYYY-MM-DD or null",
                  "extractedAddress": "string or null",
                  "replyMessage": "empathetic concise reply in detectedLanguage",
                  "recommendation": "one sentence internal ops recommendation",
                  "escalateReason": "string or null"
                }
                """.formatted(jsonUtils.toJson(ctxMap), jsonUtils.toJson(text));

            JsonNode parsed = geminiClient.generateJson(prompt);
            if (parsed != null && parsed.hasNonNull("intent") && parsed.hasNonNull("replyMessage")) {
                String langCandidate = (explicitLanguage != null && !explicitLanguage.isBlank())
                    ? explicitLanguage
                    : parsed.path("detectedLanguage").asText(ctx.language());
                String validLang = List.of("en", "hi", "mr").contains(langCandidate) ? langCandidate : ctx.language();
                double conf = Math.min(1.0, Math.max(0.0, parsed.path("confidence").asDouble(0.85)));
                String intent = parsed.path("intent").asText("unknown");

                // Safety enforcement even if LLM ignores rule
                if (!ctx.awaitingCancelConfirmation() && "confirm_cancel".equals(intent)) {
                    intent = "cancel_request";
                }

                String date = parsed.hasNonNull("extractedDate") && !"null".equals(parsed.get("extractedDate").asText())
                    ? parsed.get("extractedDate").asText()
                    : fallbackEngine.extractDate(text);
                String address = parsed.hasNonNull("extractedAddress") && !"null".equals(parsed.get("extractedAddress").asText())
                    ? parsed.get("extractedAddress").asText()
                    : fallbackEngine.extractAddress(text);
                String esc = parsed.hasNonNull("escalateReason") && !"null".equals(parsed.get("escalateReason").asText())
                    ? parsed.get("escalateReason").asText()
                    : null;

                return new AiTurnAnalysis(
                    "gemini",
                    validLang,
                    intent,
                    conf,
                    date,
                    address,
                    parsed.get("replyMessage").asText().trim(),
                    parsed.path("recommendation").asText("Proceed with recommended tool.").trim(),
                    esc
                );
            }
        }
        return fallbackEngine.analyzeReply(text, ctx, explicitLanguage);
    }

    public String localize(String lang, String en, String hi, String mr) {
        return fallbackEngine.localize(lang, en, hi, mr);
    }
}

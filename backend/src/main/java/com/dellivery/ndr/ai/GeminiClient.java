package com.dellivery.ndr.ai;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class GeminiClient {

    private static final Logger log = LoggerFactory.getLogger(GeminiClient.class);

    private final String apiKey;
    private final String model;
    private final int timeoutMs;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    public GeminiClient(
        @Value("${app.ai.gemini-api-key:}") String apiKey,
        @Value("${app.ai.gemini-model:gemini-2.0-flash}") String model,
        @Value("${app.ai.gemini-timeout-ms:9000}") int timeoutMs,
        ObjectMapper objectMapper
    ) {
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = (model == null || model.isBlank()) ? "gemini-2.0-flash" : model.trim();
        this.timeoutMs = Math.max(2000, timeoutMs);
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofMillis(this.timeoutMs))
            .build();
    }

    public boolean isConfigured() {
        return apiKey.length() > 10;
    }

    public String getModel() {
        return model;
    }

    public JsonNode generateJson(String prompt) {
        if (!isConfigured()) {
            return null;
        }
        try {
            String url = "https://generativelanguage.googleapis.com/v1beta/models/"
                + URLEncoder.encode(model, StandardCharsets.UTF_8)
                + ":generateContent?key="
                + URLEncoder.encode(apiKey, StandardCharsets.UTF_8);

            Map<String, Object> body = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of(
                    "temperature", 0.2,
                    "responseMimeType", "application/json"
                )
            );
            String payload = objectMapper.writeValueAsString(body);

            HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofMillis(timeoutMs))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(payload))
                .build();

            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                log.warn("Gemini API returned HTTP {} — falling back to deterministic engine.", resp.statusCode());
                return null;
            }
            JsonNode root = objectMapper.readTree(resp.body());
            String rawText = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText(null);
            if (rawText == null || rawText.isBlank()) {
                return null;
            }
            return objectMapper.readTree(rawText);
        } catch (Exception ex) {
            log.warn("Gemini API call failed ({}) — falling back to deterministic engine.", ex.getMessage());
            return null;
        }
    }
}

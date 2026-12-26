package com.dellivery.ndr;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.dellivery.ndr.ai.AgentToolExecutor;
import com.dellivery.ndr.dto.ToolResult;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class DelliveryApiIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AgentToolExecutor toolExecutor;

    @Test
    @Order(1)
    void healthEndpointReturnsOkAndAiStatus() throws Exception {
        mockMvc.perform(get("/api/health"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status", is("ok")))
            .andExpect(jsonPath("$.ai.provider", is("fallback")));
    }

    @Test
    @Order(2)
    void seededAnalyticsCalculationsAreConsistent() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/analytics?rtoCost=180"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.kpis.totalOrders", greaterThanOrEqualTo(20)))
            .andExpect(jsonPath("$.kpis.failedDeliveries", greaterThanOrEqualTo(15)))
            .andReturn();

        JsonNode kpis = objectMapper.readTree(res.getResponse().getContentAsString()).path("kpis");
        int recovered = kpis.path("recoveredOrders").asInt();
        assertEquals(recovered, kpis.path("rtoPrevented").asInt());
        assertEquals(recovered * 180, kpis.path("moneySavedInr").asInt());
    }

    @Test
    @Order(3)
    void webhookValidatesInputAndPreventsDuplicates() throws Exception {
        String payload = objectMapper.writeValueAsString(Map.ofEntries(
            Map.entry("eventId", "evt-unique-test-9001"),
            Map.entry("orderId", "TEST-9001"),
            Map.entry("customerName", "Pranav Kulkarni"),
            Map.entry("customerPhone", "+919822999001"),
            Map.entry("preferredLanguage", "mr"),
            Map.entry("brandName", "AyurGlow Skincare"),
            Map.entry("productName", "Test Serum"),
            Map.entry("codAmount", 999),
            Map.entry("shippingAddress", "Flat 10, FC Road, Pune"),
            Map.entry("city", "Pune"),
            Map.entry("state", "Maharashtra"),
            Map.entry("pincode", "411004"),
            Map.entry("reason", "Customer unavailable - door locked")
        ));

        mockMvc.perform(post("/api/ndr/webhook").contentType(MediaType.APPLICATION_JSON).content(payload))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.duplicate", is(false)))
            .andExpect(jsonPath("$.language", is("mr")));

        mockMvc.perform(post("/api/ndr/webhook").contentType(MediaType.APPLICATION_JSON).content(payload))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.duplicate", is(true)));
    }

    @Test
    @Order(4)
    void aiAgentOutreachAndMarathiRescheduleUpdatesTms() throws Exception {
        mockMvc.perform(post("/api/agent/process")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("orderId", "TEST-9001", "language", "mr"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.language", is("mr")))
            .andExpect(jsonPath("$.messageSent", containsString("नमस्कार")));

        mockMvc.perform(post("/api/chat/message")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                    "orderId", "TEST-9001",
                    "message", "कृपया उद्या डिलिव्हरी पाठवा"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.detectedLanguage", is("mr")))
            .andExpect(jsonPath("$.intent", is("reschedule")))
            .andExpect(jsonPath("$.caseStatus", is("recovered")))
            .andExpect(jsonPath("$.tmsStatus", is("RESCHEDULED")));

        mockMvc.perform(get("/api/orders/TEST-9001"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.order.tms_status", is("RESCHEDULED")));
    }

    @Test
    @Order(5)
    void hindiAddressUpdateWritesBackToTms() throws Exception {
        mockMvc.perform(post("/api/ndr/webhook")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                    "eventId", "evt-test-9002",
                    "orderId", "TEST-9002",
                    "customerName", "Ramesh Verma",
                    "customerPhone", "+919811999002",
                    "preferredLanguage", "hi",
                    "shippingAddress", "Old incomplete address",
                    "city", "Jaipur",
                    "state", "Rajasthan",
                    "pincode", "302019",
                    "reason", "INCOMPLETE_ADDR"
                ))))
            .andExpect(status().isCreated());

        mockMvc.perform(post("/api/chat/message")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                    "orderId", "TEST-9002",
                    "message", "सही पता है: Plot 44, Vaishali Nagar Near Metro, Jaipur 302019"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.detectedLanguage", is("hi")))
            .andExpect(jsonPath("$.intent", is("update_address")))
            .andExpect(jsonPath("$.tmsStatus", is("ADDRESS_UPDATED")));

        mockMvc.perform(get("/api/orders/TEST-9002"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.order.shipping_address", containsString("Vaishali Nagar")));
    }

    @Test
    @Order(6)
    void cancellationRequiresExplicitConfirmationGate() throws Exception {
        mockMvc.perform(post("/api/ndr/webhook")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                    "eventId", "evt-test-9003",
                    "orderId", "TEST-9003",
                    "customerName", "Asha Menon",
                    "customerPhone", "+919845999003",
                    "preferredLanguage", "en",
                    "shippingAddress", "22 Indiranagar 100ft Rd, Bengaluru",
                    "city", "Bengaluru",
                    "pincode", "560038",
                    "reason", "NOT_ORDERED"
                ))))
            .andExpect(status().isCreated());

        ToolResult blocked = toolExecutor.cancelOrder("TEST-9003", false, "test", "fallback");
        assertFalse(blocked.success());
        assertEquals("CONFIRMATION_REQUIRED", blocked.error());

        mockMvc.perform(post("/api/chat/message")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                    "orderId", "TEST-9003",
                    "message", "Please cancel my order"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.intent", is("cancel_request")))
            .andExpect(jsonPath("$.awaitingConfirmation", is(true)))
            .andExpect(jsonPath("$.tmsStatus", is("NDR_OPEN")));

        mockMvc.perform(post("/api/chat/message")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                    "orderId", "TEST-9003",
                    "message", "YES CANCEL"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.intent", is("confirm_cancel")))
            .andExpect(jsonPath("$.tmsStatus", is("CANCELLED")))
            .andExpect(jsonPath("$.caseStatus", is("cancelled")));
    }

    @Test
    @Order(7)
    void csvAndJsonPilotImportsFlagRecordsAsNonDemo() throws Exception {
        String csv = "order_id,customer_name,phone,city,pincode,shipping_address,ndr_reason,preferred_language\n"
            + "IMP-501,Meghana Joshi,+919822550501,Pune,411004,\"Flat 501, Law College Road, Pune\",Door locked,mr";
        mockMvc.perform(post("/api/ndr/import")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("format", "csv", "content", csv))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.imported", is(1)));

        mockMvc.perform(get("/api/orders/IMP-501"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.order.is_demo", is(0)));

        String jsonContent = "[{\"order_id\":\"IMP-502\",\"customer_name\":\"Karan Shah\",\"phone\":\"+919822550502\",\"city\":\"Mumbai\",\"pincode\":\"400001\",\"shipping_address\":\"Nariman Point Tower 2, Mumbai\",\"ndr_reason\":\"PHONE_NOT_ANSWERED\"}]";
        mockMvc.perform(post("/api/ndr/import")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("format", "json", "content", jsonContent))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.imported", is(1)));
    }

    @Test
    @Order(8)
    void authProtectsSettingsAndEnforcesRtoCostBounds() throws Exception {
        mockMvc.perform(patch("/api/settings")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("roi", Map.of("rtoCostInr", 185)))))
            .andExpect(status().isUnauthorized());

        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of(
                    "email", "ops@dellivery.ai",
                    "password", "Rescue2026!"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.token").isNotEmpty())
            .andReturn();

        String token = objectMapper.readTree(loginRes.getResponse().getContentAsString()).path("token").asText();

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.user.email", is("ops@dellivery.ai")));

        mockMvc.perform(patch("/api/settings")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("roi", Map.of("rtoCostInr", 185)))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.success", is(true)));

        mockMvc.perform(patch("/api/settings")
                .header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("roi", Map.of("rtoCostInr", 500)))))
            .andExpect(status().isBadRequest());
    }

    @Test
    @Order(9)
    void escalateAndConfirmDeliveryUpdateTmsCorrectly() throws Exception {
        mockMvc.perform(post("/api/ndr/DLV-1044/escalate")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(Map.of("reason", "Needs phone follow-up"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.data.tmsStatus", is("HOLD_FOR_OPERATOR")));

        ToolResult confirmed = toolExecutor.confirmDelivery("DLV-1045", "fallback");
        assertEquals("OUT_FOR_DELIVERY", confirmed.data().get("tmsStatus"));
    }
}

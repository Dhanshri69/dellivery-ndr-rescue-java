package com.dellivery.ndr.service;

import com.dellivery.ndr.audit.AuditService;
import com.dellivery.ndr.dto.NdrWebhookRequest;
import com.dellivery.ndr.tms.TmsService;
import com.dellivery.ndr.util.CsvParser;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;

@Service
public class PilotImportService {

    private final TmsService tmsService;
    private final AuditService auditService;

    public PilotImportService(TmsService tmsService, AuditService auditService) {
        this.tmsService = tmsService;
        this.auditService = auditService;
    }

    public List<Map<String, Object>> parseCsv(String csvText) {
        return CsvParser.parse(csvText);
    }

    public NdrWebhookRequest mapRowToWebhookInput(Map<String, Object> row, int idx) {
        NdrWebhookRequest req = new NdrWebhookRequest();
        String suffix = String.valueOf(System.currentTimeMillis());
        suffix = suffix.substring(Math.max(0, suffix.length() - 4));

        String orderId = pick(row, "order_id", "orderid", "order", "id", "shipment_id");
        if (orderId == null) orderId = "IMP-" + suffix + "-" + (idx + 1);

        String customerName = pick(row, "customer_name", "customer", "name", "consignee", "buyer_name");
        if (customerName == null) customerName = "Customer";

        String phone = pick(row, "phone", "customer_phone", "mobile", "contact", "consignee_phone");
        if (phone == null) phone = String.format("+919800000%03d", idx);

        String city = pick(row, "city", "destination_city", "town");
        if (city == null) city = "Mumbai";

        String state = pick(row, "state", "destination_state");
        if (state == null) state = "Maharashtra";

        String pincode = pick(row, "pincode", "pin", "postal_code", "zip");
        if (pincode == null) pincode = "400001";

        String address = pick(row, "shipping_address", "address", "delivery_address", "full_address", "street");
        if (address == null) address = city + ", " + state + " - " + pincode;

        String reason = pick(row, "ndr_reason", "reason", "failure_reason", "remark", "status_reason", "sub_status");
        if (reason == null) reason = "customer_unavailable";

        String codRaw = pick(row, "cod_amount", "amount", "order_value", "price", "total");
        BigDecimal codAmount = BigDecimal.valueOf(999);
        if (codRaw != null) {
            String digits = codRaw.replaceAll("[^\\d.]", "");
            if (!digits.isEmpty()) {
                try {
                    codAmount = new BigDecimal(digits);
                } catch (NumberFormatException ignored) {
                    codAmount = BigDecimal.valueOf(999);
                }
            }
        }

        String shortReason = reason.length() > 24 ? reason.substring(0, 24) : reason;
        req.setEventId("import:" + orderId + ":" + shortReason);
        req.setEventType("PILOT_DATASET_IMPORT");
        req.setOrderId(orderId);
        req.setAwbNumber(pick(row, "awb", "awb_number", "tracking_id", "waybill"));
        req.setCustomerName(customerName);
        req.setCustomerPhone(phone);
        req.setCustomerEmail(pick(row, "email", "customer_email"));
        req.setPreferredLanguage(pick(row, "language", "preferred_language", "lang"));

        String brand = pick(row, "brand", "brand_name", "merchant", "seller");
        req.setBrandName(brand != null ? brand : "Pilot D2C Brand");

        String product = pick(row, "product", "product_name", "item", "sku_name");
        req.setProductName(product != null ? product : "COD Order Item");

        String payMode = pick(row, "payment_mode", "payment_type", "payment");
        req.setPaymentMode("PREPAID".equalsIgnoreCase(payMode) ? "PREPAID" : "COD");
        req.setCodAmount(codAmount);
        req.setShippingAddress(address);
        req.setCity(city);
        req.setState(state);
        req.setPincode(pincode);

        String courier = pick(row, "courier", "courier_partner", "carrier");
        req.setCourierPartner(courier != null ? courier : "Dellivery Express");
        req.setReason(reason);
        req.setNotes(pick(row, "notes", "remarks", "comments"));
        req.setHubName(pick(row, "hub", "hub_name", "dc_name"));
        req.setRiderName(pick(row, "rider", "rider_name", "fe_name"));
        // Imported rows are explicitly tagged PILOT (is_demo = false / 0)
        req.setIsDemo(false);
        return req;
    }

    public Map<String, Object> importDataset(List<Map<String, Object>> rows) {
        List<String> detectedColumns = rows.isEmpty() ? List.of() : new ArrayList<>(rows.get(0).keySet());
        int imported = 0;
        int duplicates = 0;
        int failed = 0;
        List<Map<String, Object>> errors = new ArrayList<>();

        for (int i = 0; i < rows.size(); i++) {
            try {
                NdrWebhookRequest payload = mapRowToWebhookInput(rows.get(i), i);
                TmsService.WebhookIngestResult res = tmsService.ingestNdrWebhook(payload);
                if (res.duplicate()) duplicates++;
                else imported++;
            } catch (Exception ex) {
                failed++;
                Map<String, Object> err = new LinkedHashMap<>();
                err.put("row", i + 1);
                err.put("error", ex.getMessage() != null ? ex.getMessage() : "Invalid row format");
                errors.add(err);
            }
        }

        auditService.writeAuditLog("import", "imp-" + Instant.now().toString().substring(0, 19),
            null, "operator", "PILOT_DATASET_IMPORTED", Map.of(
                "totalRows", rows.size(),
                "imported", imported,
                "duplicates", duplicates,
                "failed", failed,
                "detectedColumns", detectedColumns
            ));

        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("totalRows", rows.size());
        summary.put("imported", imported);
        summary.put("duplicates", duplicates);
        summary.put("failed", failed);
        summary.put("detectedColumns", detectedColumns);
        summary.put("errors", errors);
        return summary;
    }

    private String pick(Map<String, Object> row, String... candidates) {
        for (String cand : candidates) {
            String normCand = cand.toLowerCase(Locale.ROOT).replaceAll("[\\s_-]+", "");
            for (Map.Entry<String, Object> entry : row.entrySet()) {
                if (entry.getKey() == null || entry.getValue() == null) continue;
                String normKey = entry.getKey().toLowerCase(Locale.ROOT).replaceAll("[\\s_-]+", "");
                if (normKey.equals(normCand)) {
                    String val = String.valueOf(entry.getValue()).trim();
                    if (!val.isEmpty()) return val;
                }
            }
        }
        return null;
    }
}

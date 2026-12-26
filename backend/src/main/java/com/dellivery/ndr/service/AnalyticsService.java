package com.dellivery.ndr.service;

import com.dellivery.ndr.entity.NdrCase;
import com.dellivery.ndr.mapper.EntityMapper;
import com.dellivery.ndr.repository.AuditLogRepository;
import com.dellivery.ndr.repository.NdrCaseRepository;
import com.dellivery.ndr.repository.OrderRepository;
import com.dellivery.ndr.tms.TmsService;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AnalyticsService {

    private static final Set<String> PENDING_STATUSES = Set.of(
        "pending", "ai_active", "awaiting_customer", "awaiting_confirmation"
    );
    private static final DateTimeFormatter DAY_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd").withZone(ZoneOffset.UTC);

    private final OrderRepository orderRepository;
    private final NdrCaseRepository ndrCaseRepository;
    private final AuditLogRepository auditLogRepository;
    private final TmsService tmsService;
    private final EntityMapper mapper;

    public AnalyticsService(
        OrderRepository orderRepository,
        NdrCaseRepository ndrCaseRepository,
        AuditLogRepository auditLogRepository,
        TmsService tmsService,
        EntityMapper mapper
    ) {
        this.orderRepository = orderRepository;
        this.ndrCaseRepository = ndrCaseRepository;
        this.auditLogRepository = auditLogRepository;
        this.tmsService = tmsService;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getAnalytics(Integer rtoCostParam) {
        int rtoCost = (rtoCostParam != null && rtoCostParam >= 150 && rtoCostParam <= 200)
            ? rtoCostParam
            : tmsService.getConfiguredRtoCost();

        long totalOrders = orderRepository.count();
        long demoOrdersCount = orderRepository.countByIsDemoTrue();
        List<NdrCase> allCases = ndrCaseRepository.findAllDetailedOrderByUpdatedAtDesc();

        long failedDeliveries = allCases.size();
        long recoveredOrders = 0;
        long pendingNdr = 0;
        long escalated = 0;
        long cancelled = 0;
        long rtoInitiated = 0;
        BigDecimal codAtRisk = BigDecimal.ZERO;
        BigDecimal codRecovered = BigDecimal.ZERO;

        Map<String, long[]> reasonMap = new LinkedHashMap<>();
        Map<String, long[]> langMap = new LinkedHashMap<>();
        Map<String, long[]> brandMap = new LinkedHashMap<>();
        Map<String, long[]> dayMap = new TreeMap<>();

        for (NdrCase n : allCases) {
            String st = n.getStatus();
            boolean isRecovered = "recovered".equals(st);
            boolean isPending = PENDING_STATUSES.contains(st);
            boolean isEscalated = "escalated".equals(st);
            boolean isCancelled = "cancelled".equals(st);

            if (isRecovered) {
                recoveredOrders++;
                codRecovered = codRecovered.add(n.getOrder().getCodAmount());
            }
            if (isPending) pendingNdr++;
            if (isEscalated) escalated++;
            if (isCancelled) cancelled++;
            if ("rto_initiated".equals(st)) rtoInitiated++;
            if (isPending || isEscalated) {
                codAtRisk = codAtRisk.add(n.getOrder().getCodAmount());
            }

            long[] rStats = reasonMap.computeIfAbsent(n.getReason(), k -> new long[3]);
            rStats[0]++;
            if (isRecovered) rStats[1]++;
            if (isPending) rStats[2]++;

            long[] lStats = langMap.computeIfAbsent(n.getDetectedLanguage(), k -> new long[2]);
            lStats[0]++;
            if (isRecovered) lStats[1]++;

            String brand = n.getOrder().getBrandName();
            long[] bStats = brandMap.computeIfAbsent(brand, k -> new long[2]);
            bStats[0]++;
            if (isRecovered) bStats[1]++;

            String day = DAY_FMT.format(n.getCreatedAt());
            long[] dStats = dayMap.computeIfAbsent(day, k -> new long[4]);
            dStats[0]++;
            if (isRecovered) dStats[1]++;
            if (isEscalated) dStats[2]++;
            if (isCancelled) dStats[3]++;
        }

        double recoveryRate = failedDeliveries > 0
            ? Math.round(((double) recoveredOrders / failedDeliveries) * 1000.0) / 10.0
            : 0.0;
        long rtoPrevented = recoveredOrders;
        long moneySavedInr = rtoPrevented * rtoCost;
        long potentialSavingsInr = (rtoPrevented + pendingNdr) * rtoCost;

        NumberFormat inrFmt = NumberFormat.getNumberInstance(Locale.forLanguageTag("en-IN"));
        inrFmt.setMaximumFractionDigits(0);

        Map<String, Object> formula = new LinkedHashMap<>();
        formula.put("recoveryRate", recoveredOrders + " / " + (failedDeliveries > 0 ? failedDeliveries : 1) + " × 100 = " + recoveryRate + "%");
        formula.put("moneySaved", rtoPrevented + " prevented RTOs × ₹" + rtoCost + " = ₹" + inrFmt.format(moneySavedInr));

        Map<String, Object> kpis = new LinkedHashMap<>();
        kpis.put("totalOrders", totalOrders);
        kpis.put("failedDeliveries", failedDeliveries);
        kpis.put("recoveredOrders", recoveredOrders);
        kpis.put("pendingNdr", pendingNdr);
        kpis.put("escalated", escalated);
        kpis.put("cancelled", cancelled);
        kpis.put("rtoInitiated", rtoInitiated);
        kpis.put("rtoPrevented", rtoPrevented);
        kpis.put("recoveryRate", recoveryRate);
        kpis.put("rtoCostInr", rtoCost);
        kpis.put("moneySavedInr", moneySavedInr);
        kpis.put("potentialSavingsInr", potentialSavingsInr);
        kpis.put("codValueAtRisk", codAtRisk);
        kpis.put("codValueRecovered", codRecovered);
        kpis.put("demoOrdersCount", demoOrdersCount);
        kpis.put("formula", formula);

        List<Map<String, Object>> byReason = reasonMap.entrySet().stream()
            .sorted(Comparator.comparingLong((Map.Entry<String, long[]> e) -> e.getValue()[0]).reversed())
            .map(e -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("reason", e.getKey());
                m.put("total", e.getValue()[0]);
                m.put("recovered", e.getValue()[1]);
                m.put("pending", e.getValue()[2]);
                return m;
            }).toList();

        List<Map<String, Object>> byLanguage = langMap.entrySet().stream()
            .sorted(Comparator.comparingLong((Map.Entry<String, long[]> e) -> e.getValue()[0]).reversed())
            .map(e -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("language", e.getKey());
                m.put("total", e.getValue()[0]);
                m.put("recovered", e.getValue()[1]);
                return m;
            }).toList();

        List<Map<String, Object>> byBrand = brandMap.entrySet().stream()
            .sorted(Comparator.comparingLong((Map.Entry<String, long[]> e) -> e.getValue()[0]).reversed())
            .map(e -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("brand", e.getKey());
                m.put("total", e.getValue()[0]);
                m.put("recovered", e.getValue()[1]);
                m.put("revenue_saved", e.getValue()[1] * rtoCost);
                return m;
            }).toList();

        List<Map<String, Object>> dailyTrends = new ArrayList<>();
        for (Map.Entry<String, long[]> e : dayMap.entrySet()) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("day", e.getKey());
            m.put("total", e.getValue()[0]);
            m.put("recovered", e.getValue()[1]);
            m.put("escalated", e.getValue()[2]);
            m.put("cancelled", e.getValue()[3]);
            m.put("savingsInr", e.getValue()[1] * rtoCost);
            dailyTrends.add(m);
            if (dailyTrends.size() >= 14) break;
        }

        List<Map<String, Object>> recentActivity = auditLogRepository
            .findAllByOrderByCreatedAtDesc(PageRequest.of(0, 20))
            .stream()
            .map(mapper::toAuditLogMap)
            .toList();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("kpis", kpis);
        response.put("byReason", byReason);
        response.put("byLanguage", byLanguage);
        response.put("byBrand", byBrand);
        response.put("dailyTrends", dailyTrends);
        response.put("recentActivity", recentActivity);
        return response;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAuditLogs(String orderId, int limit) {
        int safeLimit = Math.min(200, Math.max(10, limit));
        var pageable = PageRequest.of(0, safeLimit);
        if (orderId != null && !orderId.isBlank()) {
            return auditLogRepository.findByOrderIdOrderByCreatedAtDesc(orderId.trim(), pageable)
                .stream().map(mapper::toAuditLogMap).toList();
        }
        return auditLogRepository.findAllByOrderByCreatedAtDesc(pageable)
            .stream().map(mapper::toAuditLogMap).toList();
    }
}

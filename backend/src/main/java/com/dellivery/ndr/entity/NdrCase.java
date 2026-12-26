package com.dellivery.ndr.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "ndr_cases", indexes = {
    @Index(name = "idx_ndr_cases_status", columnList = "status"),
    @Index(name = "idx_ndr_cases_reason", columnList = "reason"),
    @Index(name = "idx_ndr_cases_lang", columnList = "detected_language")
})
public class NdrCase {

    @Id
    @Column(length = 64)
    private String id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false, unique = true)
    private OrderEntity order;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id", nullable = false)
    private Customer customer;

    @Column(nullable = false, length = 40)
    private String reason;

    @Column(name = "raw_reason", nullable = false, length = 255)
    private String rawReason;

    @Column(nullable = false, length = 32)
    private String status = "pending";

    @Column(name = "ai_stage", nullable = false, length = 40)
    private String aiStage = "event_received";

    @Column(name = "detected_language", nullable = false, length = 8)
    private String detectedLanguage = "en";

    @Column(name = "last_intent", length = 40)
    private String lastIntent;

    @Column(nullable = false)
    private double confidence = 0.0;

    @Column(name = "recovery_action", length = 64)
    private String recoveryAction;

    @Column(columnDefinition = "TEXT")
    private String recommendation;

    @Column(name = "customer_last_reply", columnDefinition = "TEXT")
    private String customerLastReply;

    @Column(name = "pending_action", length = 64)
    private String pendingAction;

    @Column(name = "pending_payload", columnDefinition = "TEXT")
    private String pendingPayload;

    @Column(name = "escalation_reason", columnDefinition = "TEXT")
    private String escalationReason;

    @Column(nullable = false, length = 16)
    private String priority = "medium";

    @Column(name = "rto_cost_estimate", nullable = false, precision = 10, scale = 2)
    private BigDecimal rtoCostEstimate = BigDecimal.valueOf(175);

    @Column(name = "recovered_at")
    private Instant recoveredAt;

    @Column(name = "is_demo", nullable = false)
    private boolean isDemo = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public NdrCase() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public OrderEntity getOrder() { return order; }
    public void setOrder(OrderEntity order) { this.order = order; }

    public Customer getCustomer() { return customer; }
    public void setCustomer(Customer customer) { this.customer = customer; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }

    public String getRawReason() { return rawReason; }
    public void setRawReason(String rawReason) { this.rawReason = rawReason; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getAiStage() { return aiStage; }
    public void setAiStage(String aiStage) { this.aiStage = aiStage; }

    public String getDetectedLanguage() { return detectedLanguage; }
    public void setDetectedLanguage(String detectedLanguage) { this.detectedLanguage = detectedLanguage; }

    public String getLastIntent() { return lastIntent; }
    public void setLastIntent(String lastIntent) { this.lastIntent = lastIntent; }

    public double getConfidence() { return confidence; }
    public void setConfidence(double confidence) { this.confidence = confidence; }

    public String getRecoveryAction() { return recoveryAction; }
    public void setRecoveryAction(String recoveryAction) { this.recoveryAction = recoveryAction; }

    public String getRecommendation() { return recommendation; }
    public void setRecommendation(String recommendation) { this.recommendation = recommendation; }

    public String getCustomerLastReply() { return customerLastReply; }
    public void setCustomerLastReply(String customerLastReply) { this.customerLastReply = customerLastReply; }

    public String getPendingAction() { return pendingAction; }
    public void setPendingAction(String pendingAction) { this.pendingAction = pendingAction; }

    public String getPendingPayload() { return pendingPayload; }
    public void setPendingPayload(String pendingPayload) { this.pendingPayload = pendingPayload; }

    public String getEscalationReason() { return escalationReason; }
    public void setEscalationReason(String escalationReason) { this.escalationReason = escalationReason; }

    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }

    public BigDecimal getRtoCostEstimate() { return rtoCostEstimate; }
    public void setRtoCostEstimate(BigDecimal rtoCostEstimate) { this.rtoCostEstimate = rtoCostEstimate; }

    public Instant getRecoveredAt() { return recoveredAt; }
    public void setRecoveredAt(Instant recoveredAt) { this.recoveredAt = recoveredAt; }

    public boolean isDemo() { return isDemo; }
    public void setDemo(boolean demo) { isDemo = demo; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}

package com.dellivery.ndr.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "agent_actions", indexes = {
    @Index(name = "idx_agent_actions_order", columnList = "order_id"),
    @Index(name = "idx_agent_actions_case", columnList = "ndr_case_id")
})
public class AgentAction {

    @Id
    @Column(length = 64)
    private String id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ndr_case_id", nullable = false)
    private NdrCase ndrCase;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_id", nullable = false)
    private OrderEntity order;

    @Column(name = "tool_name", nullable = false, length = 64)
    private String toolName;

    @Column(name = "input_json", nullable = false, columnDefinition = "TEXT")
    private String inputJson;

    @Column(name = "output_json", nullable = false, columnDefinition = "TEXT")
    private String outputJson;

    @Column(nullable = false, length = 16)
    private String status;

    @Column(name = "duration_ms", nullable = false)
    private long durationMs = 0L;

    @Column(nullable = false, length = 32)
    private String provider = "fallback";

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    public AgentAction() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public NdrCase getNdrCase() { return ndrCase; }
    public void setNdrCase(NdrCase ndrCase) { this.ndrCase = ndrCase; }

    public OrderEntity getOrder() { return order; }
    public void setOrder(OrderEntity order) { this.order = order; }

    public String getToolName() { return toolName; }
    public void setToolName(String toolName) { this.toolName = toolName; }

    public String getInputJson() { return inputJson; }
    public void setInputJson(String inputJson) { this.inputJson = inputJson; }

    public String getOutputJson() { return outputJson; }
    public void setOutputJson(String outputJson) { this.outputJson = outputJson; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public long getDurationMs() { return durationMs; }
    public void setDurationMs(long durationMs) { this.durationMs = durationMs; }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}

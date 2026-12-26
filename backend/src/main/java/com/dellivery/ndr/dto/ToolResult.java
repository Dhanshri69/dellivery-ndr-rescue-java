package com.dellivery.ndr.dto;

import java.util.Map;

public record ToolResult(
    boolean success,
    String toolName,
    String orderId,
    String message,
    Map<String, Object> data,
    String error,
    String executedAt
) {
    public static ToolResult ok(String toolName, String orderId, String message, Map<String, Object> data, String executedAt) {
        return new ToolResult(true, toolName, orderId, message, data, null, executedAt);
    }

    public static ToolResult fail(String toolName, String orderId, String message, String error, String executedAt) {
        return new ToolResult(false, toolName, orderId, message, null, error, executedAt);
    }
}

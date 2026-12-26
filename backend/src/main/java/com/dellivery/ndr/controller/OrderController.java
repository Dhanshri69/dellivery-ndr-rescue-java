package com.dellivery.ndr.controller;

import com.dellivery.ndr.ai.AgentToolExecutor;
import com.dellivery.ndr.dto.AddressUpdateRequest;
import com.dellivery.ndr.dto.AuthUserDto;
import com.dellivery.ndr.dto.RescheduleRequest;
import com.dellivery.ndr.dto.TmsStatusUpdateRequest;
import com.dellivery.ndr.dto.ToolResult;
import com.dellivery.ndr.entity.NdrCase;
import com.dellivery.ndr.entity.OrderEntity;
import com.dellivery.ndr.exception.ResourceNotFoundException;
import com.dellivery.ndr.mapper.EntityMapper;
import com.dellivery.ndr.repository.AuditLogRepository;
import com.dellivery.ndr.repository.DeliveryAttemptRepository;
import com.dellivery.ndr.repository.NdrCaseRepository;
import com.dellivery.ndr.repository.OrderRepository;
import com.dellivery.ndr.tms.TmsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/orders")
@Tag(name = "Orders & TMS", description = "Simulated TMS order management, rescheduling, and address updates")
public class OrderController {

    private final OrderRepository orderRepository;
    private final NdrCaseRepository ndrCaseRepository;
    private final DeliveryAttemptRepository attemptRepository;
    private final AuditLogRepository auditLogRepository;
    private final TmsService tmsService;
    private final AgentToolExecutor toolExecutor;
    private final EntityMapper mapper;

    public OrderController(
        OrderRepository orderRepository,
        NdrCaseRepository ndrCaseRepository,
        DeliveryAttemptRepository attemptRepository,
        AuditLogRepository auditLogRepository,
        TmsService tmsService,
        AgentToolExecutor toolExecutor,
        EntityMapper mapper
    ) {
        this.orderRepository = orderRepository;
        this.ndrCaseRepository = ndrCaseRepository;
        this.attemptRepository = attemptRepository;
        this.auditLogRepository = auditLogRepository;
        this.tmsService = tmsService;
        this.toolExecutor = toolExecutor;
        this.mapper = mapper;
    }

    @GetMapping
    @Transactional(readOnly = true)
    @Operation(summary = "List all orders in simulated TMS")
    public Map<String, Object> listOrders() {
        List<OrderEntity> orders = orderRepository.findAllWithCustomerOrderByUpdatedAtDesc();
        List<Map<String, Object>> payload = orders.stream()
            .map(o -> mapper.toOrderMap(o, ndrCaseRepository.findByOrderId(o.getId()).orElse(null)))
            .toList();
        return Map.of("orders", payload, "total", payload.size());
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    @Operation(summary = "Get order detail by order ID or AWB number")
    public Map<String, Object> getOrder(@PathVariable String id) {
        OrderEntity order = orderRepository.findById(id)
            .or(() -> orderRepository.findByAwbNumber(id))
            .orElseThrow(() -> new ResourceNotFoundException("Order " + id + " not found."));
        String actualOrderId = order.getId();
        NdrCase ndrCase = ndrCaseRepository.findByOrderId(actualOrderId).orElse(null);

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("order", mapper.toOrderMap(order, ndrCase));
        res.put("ndrCase", ndrCase != null ? mapper.toRawNdrCaseMap(ndrCase) : null);
        res.put("deliveryAttempts", attemptRepository.findByOrderIdOrderByAttemptNumberDesc(actualOrderId)
            .stream().map(mapper::toDeliveryAttemptMap).toList());
        res.put("auditLogs", auditLogRepository.findByOrderIdOrderByCreatedAtDesc(actualOrderId, PageRequest.of(0, 30))
            .stream().map(mapper::toAuditLogMap).toList());
        return res;
    }

    @PatchMapping("/{id}/status")
    @Operation(summary = "Write back TMS order status")
    public Map<String, Object> updateStatus(@PathVariable String id, @Valid @RequestBody TmsStatusUpdateRequest req) {
        String actor = "tms_api";
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthUserDto user) {
            actor = user.email();
        }
        Map<String, Object> details = req.note() != null ? Map.of("note", req.note()) : null;
        OrderEntity updated = tmsService.updateTmsOrderStatus(id, req.status(), actor, details);
        return Map.of("success", true, "order", mapper.toOrderMap(updated, ndrCaseRepository.findByOrderId(id).orElse(null)));
    }

    @PostMapping("/{id}/reschedule")
    @Operation(summary = "Validate YYYY-MM-DD date and reschedule delivery in TMS")
    public ResponseEntity<ToolResult> reschedule(@PathVariable String id, @Valid @RequestBody RescheduleRequest req) {
        ToolResult result = toolExecutor.rescheduleDelivery(id, req.date(), "tms_api");
        return ResponseEntity.status(result.success() ? HttpStatus.OK : HttpStatus.BAD_REQUEST).body(result);
    }

    @PatchMapping("/{id}/address")
    @Operation(summary = "Validate and update shipping address in TMS")
    public ResponseEntity<ToolResult> updateAddress(@PathVariable String id, @Valid @RequestBody AddressUpdateRequest req) {
        ToolResult result = toolExecutor.updateDeliveryAddress(id, req.address(), "tms_api");
        return ResponseEntity.status(result.success() ? HttpStatus.OK : HttpStatus.BAD_REQUEST).body(result);
    }
}

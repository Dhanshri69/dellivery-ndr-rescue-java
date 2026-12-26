# Architecture — Dellivery NDR Rescue (Java 21 Migration)

## Layered Architecture

```
React 18 + TypeScript + Axios + Three.js + Recharts
        │  REST / JSON  (Bearer JWT)
        ▼
┌──────────────────────────────────────────────────────────┐
│                 Spring Boot 3.4 Backend                  │
│  SecurityConfig + JwtAuthenticationFilter (Stateless)    │
│  Controllers  →  Services / AI / TMS  →  JPA Repos       │
│                                                          │
│  ┌──────────────────────┐   ┌─────────────────────────┐  │
│  │ AgentWorkflowService │──▶│ AiService               │  │
│  │ (14-step orchestrator│   │  • GeminiAiClient       │  │
│  │  + 8 validated tools)│   │  • FallbackAiEngine     │  │
│  └──────────┬───────────┘   └─────────────────────────┘  │
│             ▼                                            │
│  ┌──────────────────────┐   ┌─────────────────────────┐  │
│  │ TmsService           │   │ AuditService            │  │
│  │ (Idempotent webhooks │   │ (Immutable action trail)│  │
│  │  + status writeback) │   └─────────────────────────┘  │
│  └──────────────────────┘                                │
└──────────────────────────┬───────────────────────────────┘
                           ▼
        MySQL 8 (utf8mb4, 12 relational tables)
  users · customers · orders · ndr_cases · conversations
  messages · agent_actions · delivery_attempts · audit_logs
  integrations · settings · webhooks
```

## 14-Step Stateful AI Recovery Workflow

1. Receive NDR event (`POST /api/ndr/webhook` with idempotency check)
2. Validate order information (`get_order_details`)
3. Validate customer information (`get_order_details`)
4. Create recovery case & conversation thread
5. Classify delivery failure reason (`classify_ndr_reason`)
6. Detect customer language (`en`, `hi`, `mr`)
7. Generate personalized recovery message (Gemini API or deterministic fallback)
8. Send customer outreach message (`send_customer_message`)
9. Receive customer response (`POST /api/chat/message`)
10. Detect customer intent & confidence score
11. Validate requested action (explicit confirmation gate for cancellations)
12. Execute appropriate backend tool (8 validated tools)
13. Update TMS order status (`RESCHEDULED`, `ADDRESS_UPDATED`, `OUT_FOR_DELIVERY`, `CANCELLED`, `HOLD_FOR_OPERATOR`)
14. Save audit logs & escalate unresolved cases (`escalate_to_human`)

## 8 Validated AI Backend Tools

1. `get_order_details`
2. `classify_ndr_reason`
3. `send_customer_message`
4. `update_delivery_address`
5. `reschedule_delivery`
6. `confirm_delivery`
7. `cancel_order` (requires `explicitlyConfirmed == true`)
8. `escalate_to_human`

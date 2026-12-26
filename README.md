# Dellivery NDR Rescue — Java 21 / Spring Boot 3 / MySQL 8 Edition

Complete technology migration of **Dellivery NDR Rescue** (Dashboard Branding: **Dellivery Assist**) from Node.js/Express/SQLite to **Java 21, Spring Boot 3.4, Spring Security + JWT, Spring Data JPA/Hibernate, and MySQL 8**, preserving all 7 modules, the 14-step stateful AI agent workflow, all 8 validated backend tools, multilingual EN/HI/MR support, simulated TMS, and the dark-navy glassmorphism UI with Three.js 3D logistics visualization.

---

## Demo Credentials

- **Email:** `ops@dellivery.ai`
- **Password:** `Rescue2026!`

*(Seeded automatically on startup with BCrypt password hashing and role `ADMIN`.)*

---

## Architecture & Project Structure

```
dellivery-ndr-rescue/
├── backend/                          # Java 21 + Spring Boot 3.4 + Maven
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/dellivery/ndr/
│       │   ├── DelliveryApplication.java
│       │   ├── config/               # SecurityConfig, OpenApiConfig, DataInitializer
│       │   ├── security/             # JwtService (JJWT 0.12), JwtAuthenticationFilter, CustomUserDetailsService
│       │   ├── controller/           # 9 REST controllers (Health, Auth, Ndr, Order, Agent, Chat, Analytics, Settings, Demo)
│       │   ├── service/              # PilotImportService, AnalyticsService, SettingsService, DemoDataService
│       │   ├── repository/           # 12 Spring Data JPA repositories
│       │   ├── entity/               # 12 JPA entities matching MySQL 8 schema
│       │   ├── dto/                  # Request/Response DTOs with Jakarta Bean Validation
│       │   ├── mapper/               # EntityMapper (exact REST JSON contract mapping)
│       │   ├── exception/            # ApiException, ResourceNotFoundException, GlobalExceptionHandler
│       │   ├── ai/                   # GeminiClient, MultilingualFallbackEngine, AiService, AgentToolExecutor, AgentWorkflowService
│       │   ├── tms/                  # TmsService (simulated TMS + idempotent webhooks)
│       │   ├── audit/                # AuditService
│       │   └── util/                 # JsonUtils, CsvParser
│       ├── main/resources/
│       │   ├── application.properties
│       │   ├── application-dev.properties
│       │   ├── application-prod.properties
│       │   ├── schema-mysql.sql      # Complete MySQL 8 DDL (12 tables + indexes + FKs)
│       │   └── data.sql
│       └── test/                     # JUnit 5 unit & SpringBootTest MockMvc integration tests
├── frontend/                         # React 18 + TypeScript + Vite + Tailwind + Three.js + Recharts + Axios
│   ├── package.json
│   └── src/
│       ├── assets/
│       ├── components/               # Layout, Hero3D, AmbientParticles, KpiCard, StatusBadge, CaseDetailDrawer, PilotImportModal, ProtectedRoute, LoginModal, ErrorBoundary, ToastContainer
│       ├── context/                  # AuthContext
│       ├── hooks/                    # useToast
│       ├── pages/                    # LoginPage, OverviewPage, NdrManagementPage, AgentConsolePage, CustomerChatPage, AnalyticsPage, SettingsPage
│       ├── services/                 # Axios API client with JWT interceptor (api.ts)
│       ├── types/                    # TypeScript interfaces & labels
│       ├── utils/                    # Formatters
│       ├── App.tsx
│       └── main.tsx
├── docker-compose.yml                # One-command MySQL 8 local database
├── .env.example                      # Environment variable template
└── sample-pilot-pack.csv             # Sample pilot CSV dataset for testing auto-column import
```

---

## Modules Implemented

1. **Admin Login & Authentication (`/login`)** — Spring Security 6, BCrypt hashing, JJWT HS256 bearer tokens, `users` table, role-based access (`ADMIN`/`OPERATOR`), protected routes, secure logout.
2. **Overview Dashboard (`/`)** — Three.js 3D delivery logistics animation, animated routes & orbital AI rings, live DB-driven KPIs, area & bar charts, transparent ROI formula, recent activity feed, one-click live demo.
3. **NDR Management System (`/ndr`)** — Search/filter by order ID, customer, phone, brand, reason, status, language; slide-over case inspection drawer; delivery attempts; trigger/retry AI; manual resolve; human escalation; live TMS webhook simulator; CSV/JSON Pilot Pack importer with auto-column mapping and `DEMO` vs `PILOT` badges.
4. **AI Agent Console (`/agent`)** — Complete 14-step stateful recovery workflow stepper, 8 registered backend tools (`get_order_details`, `classify_ndr_reason`, `send_customer_message`, `update_delivery_address`, `reschedule_delivery`, `confirm_delivery`, `cancel_order`, `escalate_to_human`), provider status (`Gemini Live` vs `Deterministic Fallback`), input & output JSON execution logs.
5. **Customer WhatsApp-Style Chat (`/chat` — Dellivery Assist)** — Conversation threads, English/Hindi/Marathi selector & auto-detection, localized quick replies, inline reschedule date picker, inline address correction form, explicit cancellation confirmation banner, human support handoff, backend tool receipts, live TMS status sync.
6. **Analytics Dashboard (`/analytics`)** — Live DB-driven Recharts bar/line/pie/composed charts (reason, daily trends + INR savings, language distribution, brand breakdown) and interactive **₹150–₹200 RTO cost simulator slider**.
7. **Settings & Integrations (`/settings`)** — Business config, AI config, language defaults, notifications, strict ₹150–₹200 ROI cost bounds, integration ping tests, JWT-protected save & demo dataset reset.

---

## Prerequisites

- **Java 21 (JDK 21)** (e.g., Eclipse Temurin 21)
- **Apache Maven 3.9+**
- **MySQL 8.0+** (or Docker Desktop for one-command MySQL)
- **Node.js 20+** and **npm**

---

## Step-by-Step Local Setup & Run Commands

### 1. Start MySQL 8 & Create Database

**Option A — Docker Compose (Recommended):**
```bash
docker compose up -d
```

**Option B — Local MySQL Workbench / CLI:**
```sql
CREATE DATABASE IF NOT EXISTS dellivery_ndr
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
```
Optionally execute `backend/src/main/resources/schema-mysql.sql` in MySQL Workbench (Hibernate `ddl-auto=update` in `dev` profile also creates/updates tables automatically).

### 2. Configure Environment Variables (Optional)

Copy `.env.example` to `.env` or export environment variables in your terminal:
```powershell
# PowerShell
$env:DB_URL="jdbc:mysql://localhost:3306/dellivery_ndr?createDatabaseIfNotExist=true&useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC&characterEncoding=utf8"
$env:DB_USERNAME="root"
$env:DB_PASSWORD="root"
# Optional — omit to use deterministic EN/HI/MR fallback engine
$env:GEMINI_API_KEY=""
```

### 3. Run the Spring Boot Backend

```bash
cd backend
mvn clean spring-boot:run
```
- API base URL: `http://localhost:4000`
- Swagger UI: `http://localhost:4000/swagger-ui.html`
- OpenAPI JSON: `http://localhost:4000/v3/api-docs`
- Health check: `http://localhost:4000/api/health`

On first startup (`dev` profile), `DataInitializer` seeds:
- Admin user: `ops@dellivery.ai` / `Rescue2026!` (BCrypt hashed)
- 22 `DEMO` orders (18 NDR cases across EN/HI/MR + 4 healthy orders)
- Settings & 4 integration entries

### 4. Install & Run the React Frontend

In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
*(On Windows PowerShell if script execution policy blocks `npm`, use `npm.cmd install` and `npm.cmd run dev`.)*

Open `http://localhost:5173` — sign in with `ops@dellivery.ai` / `Rescue2026!`.

### 5. Run Backend Automated Tests

Uses JUnit 5 + Spring Boot Test + MockMvc + H2 in MySQL compatibility mode (no live MySQL required for tests):
```bash
cd backend
mvn test
```

### 6. Build for Production

**Backend JAR:**
```bash
cd backend
mvn clean package -DskipTests
java -jar target/dellivery-ndr-rescue-1.0.0.jar --spring.profiles.active=prod
```

**Frontend Static Bundle:**
```bash
cd frontend
npm run build
```
Output is generated in `frontend/dist/`.

---

## REST API Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/api/health` | Public | Health check & AI engine status |
| `POST` | `/api/auth/login` | Public | Email/password login → JWT token |
| `GET` | `/api/auth/me` | JWT | Validate session & return current user |
| `POST` | `/api/auth/logout` | Public | Stateless logout |
| `GET` | `/api/ndr` | Public* | Search & filter NDR cases |
| `GET` | `/api/ndr/{id}` | Public* | Case detail, attempts, tool logs, audit trail |
| `POST` | `/api/ndr/webhook` | Secret** | Ingest TMS NDR event (idempotent) |
| `POST` | `/api/ndr/{id}/retry` | Public* | Trigger/retry AI recovery outreach |
| `PATCH` | `/api/ndr/{id}/status` | Public* | Manual operator status update |
| `POST` | `/api/ndr/{id}/escalate` | Public* | Escalate case to human operator queue |
| `POST` | `/api/ndr/import` | Public* | Import CSV/JSON pilot dataset (`PILOT` flag) |
| `GET` | `/api/ndr/webhooks/recent` | Public* | Recent webhook events log |
| `GET` | `/api/orders` | Public* | List all TMS orders |
| `GET` | `/api/orders/{id}` | Public* | Get order by order ID or AWB |
| `PATCH` | `/api/orders/{id}/status` | Public* | Update TMS order status |
| `POST` | `/api/orders/{id}/reschedule` | Public* | Validate `YYYY-MM-DD` & reschedule |
| `PATCH` | `/api/orders/{id}/address` | Public* | Validate & update shipping address |
| `POST` | `/api/agent/process` | Public* | Trigger 14-step AI recovery workflow |
| `GET` | `/api/agent/status` | Public | AI provider status |
| `GET` | `/api/agent/actions` | Public* | Tool execution logs |
| `GET` | `/api/agent/activity` | Public* | Agent console live snapshot |
| `GET` | `/api/chat/conversations` | Public* | List conversation threads |
| `GET` | `/api/chat/{orderId}` | Public* | Get chat history & context |
| `POST` | `/api/chat/message` | Public* | Process customer message & run tools |
| `POST` | `/api/chat/{orderId}/language` | Public* | Switch language (`en`/`hi`/`mr`) |
| `GET` | `/api/analytics` | Public* | KPIs, ROI formulas, trends, breakdowns |
| `GET` | `/api/analytics/audit-logs` | Public* | System audit trail |
| `GET` | `/api/settings` | Public* | Fetch config & integrations |
| `PATCH` | `/api/settings` | JWT (`ADMIN`/`OPERATOR`) | Update settings (₹150–₹200 RTO check) |
| `POST` | `/api/settings/integrations/{id}/test` | Public* | Test integration connectivity |
| `POST` | `/api/demo/simulate-ndr` | Public* | Simulate live NDR webhook + AI outreach |
| `POST` | `/api/demo/reset` | JWT (`ADMIN`/`OPERATOR`) | Reset demo dataset |

*\*Evaluator-friendly in demo mode; JWT token is automatically attached by Axios interceptor after login.*  
*\*\*Enforced via `X-TMS-Webhook-Secret` header when `TMS_WEBHOOK_REQUIRE_SECRET=true` (`prod` profile).*

---

## Testing APIs with cURL / Postman

```bash
# 1. Login
curl -X POST http://localhost:4000/api/auth/login ^
  -H "Content-Type: application/json" ^
  -d "{\"email\":\"ops@dellivery.ai\",\"password\":\"Rescue2026!\"}"

# 2. Health check
curl http://localhost:4000/api/health

# 3. Analytics with ₹185 RTO cost
curl "http://localhost:4000/api/analytics?rtoCost=185"

# 4. Simulate NDR webhook
curl -X POST http://localhost:4000/api/ndr/webhook ^
  -H "Content-Type: application/json" ^
  -d "{\"eventId\":\"evt-demo-100\",\"orderId\":\"DLV-9100\",\"customerName\":\"Rahul Patil\",\"customerPhone\":\"+919822009100\",\"preferredLanguage\":\"mr\",\"shippingAddress\":\"FC Road, Pune\",\"city\":\"Pune\",\"pincode\":\"411004\",\"reason\":\"Door locked\"}"
```

---

## Notes on Simulators & External Credentials

- **Google Gemini API:** Optional. Without `GEMINI_API_KEY`, the backend automatically runs `MultilingualFallbackEngine` for English, Hindi, and Marathi.
- **TMS & WhatsApp Bridge:** External carrier TMS and WhatsApp Business Cloud API require merchant credentials; this project includes a full database-backed **Simulated TMS** (with idempotency keys and audit logging) and **Dellivery Assist** chat simulator.

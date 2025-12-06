# TERMS OF REFERENCE (TOR)
## TaxBridge PH: BIR Electronic Invoicing System (EIS) Compliance Middleware
### Hybrid Fiscal Compliance Platform (Monorepo Architecture)

## 1.0 PROJECT BACKGROUND AND OBJECTIVES

### 1.1 Context
The Bureau of Internal Revenue (BIR) mandates Large Taxpayers, e-commerce merchants, and exporters to transmit sales data electronically through the Electronic Invoicing System (EIS) per Revenue Regulations (RR) No. 8-2022, as amended by RR No. 11-2025 and RR No. 26-2025. Compliance requires structured JSON payload transmission within 72 hours of transaction generation, using RSA-256 digital signatures, with 10-year data retention requirements. The evolving regulatory landscape under TRAIN and CREATE MORE laws demands a system architected for immutable fiscal records and high-integrity transaction processing.

### 1.2 Project Objective
Design, develop, and deploy a multi-tenant B2B SaaS middleware platform ("TaxBridge PH") that:

- Bridges legacy ERP/accounting systems to BIR EIS APIs through a secure, type-safe backend
- Enforces cryptographically valid JSON Web Signatures (JWS) using RS256 algorithm via isolated cryptographic services
- Guarantees data isolation between tenants via Row Level Security (RLS) enforced at the database engine level
- Provides real-time compliance monitoring, automated transmission, and enterprise-scale bulk processing
- Achieves production readiness by Q4 2025 to allow voluntary adoption before mandatory compliance deadline of December 31, 2026

### 1.3 Strategic Alignment
This project operationalizes "Guardrailed Vibe Coding" within a Turborepo-managed monorepo—leveraging AI-augmented development (Cursor IDE) under strict architectural guardrails to accelerate delivery while enforcing "Shared-First" type safety, immutable audit trails, and zero-trust security boundaries.

## 2.0 SCOPE OF WORK

The Contractor shall deliver a complete, production-ready software system as a Turborepo monorepo comprising deployable applications and shared packages:

### 2.1 Ingestion Subsystem
- **Manual Entry**: Web-based form with real-time Zod validation using schemas from packages/shared-types
- **CSV Bulk Upload**: Streaming parser handling 50,000+ records per file via "Stream-to-Storage" pattern; direct upload to object storage bypassing API server
- **REST API**: Secure NestJS endpoints for programmatic ERP integration; OpenAPI spec auto-generation
- **Data Validation Pipeline**: Immediate rejection of malformed data at API gateway using shared Zod schemas before queueing

### 2.2 Compliance Subsystem (Core Regulatory Engine)
- **Zod Schema Enforcement**: Implement BirInvoiceSchema (Section 6.1) in packages/shared-types as the single source of truth for frontend, backend, and database validation
- **JWS Signing Service**: Isolated NestJS service using node-jose library with mandatory RS256 algorithm; private key material never exposed to frontend
- **Key Management**: Encrypted storage of RSA private keys (PEM format) with Key ID (kid) versioning; repository pattern for key rotation
- **Transmission State Machine**: Track invoice lifecycle: draft → signed → queued → transmitted → acknowledged/rejected

### 2.3 Transmission & Async Processing Subsystem
- **BIR API Integration**: BullMQ queue (bir-transmission) handling HTTP client authentication, rate limiting, and synchronous response processing with exponential backoff
- **Error Code Interpreter**: Automated handling of BIR response codes (SUC001, SYN002, SYN003, FRS001)
- **3-Day Watchdog Service**: Hourly cron job identifying signed invoices exceeding 48-hour threshold; triggers immediate transmission with admin alerts
- **Worker Isolation**: CPU-intensive tasks (CSV parsing, cryptographic signing) run in sandboxed processes to prevent event loop blocking

### 2.4 Governance & Security Subsystem
- **Multi-Tenancy**: Complete data isolation using PostgreSQL RLS policies; Drizzle repository methods must implicitly respect tenant boundaries
- **Zero-Trust Authentication**: Supabase Auth for identity management; NestJS Passport-JWT strategy with JWKS-RSA public key verification; no shared secrets
- **Role-Based Access Control (RBAC)**: Admin, Manager, Accountant roles enforced via NestJS Guards
- **Audit Trail**: Immutable audit_logs table; PostgreSQL pgaudit extension logging all mutations; application-level triggers for state change diffs

## 3.0 TECHNICAL SPECIFICATIONS (NON-NEGOTIABLE)

### 3.1 Monorepo Architecture & Tooling

| Component | Specification | Justification |
|----------|--------------|---------------|
| Build System | Turborepo 2.0+ | Intelligent caching across packages; CI/CD pipeline optimization |
| Package Manager | pnpm 9.x+ | Strict dependency enforcement; eliminates phantom dependencies; disk efficiency |
| Workspace Structure | Exact structure from Section 2.2 | Enforces modularity; enables independent deployment of apps |
| Root Scripts | turbo build, turbo dev, turbo db:generate | Orchestrates tasks with dependency graph awareness |

### 3.2 Technology Stack per Workspace

| Workspace | Technology Stack | Critical Constraints |
|-----------|------------------|---------------------|
| apps/web | Next.js 15 (App Router), React 19, Tailwind CSS, TanStack Table, React Hook Form | Default to Server Components; use Orval-generated hooks only |
| apps/api | NestJS 10, Fastify Adapter, Passport-JWT, BullMQ, node-jose | Constructor injection only; never manual DB client instantiation |
| packages/database | Drizzle ORM, postgres.js driver, drizzle-kit | Use numeric type for all financial fields; repository pattern mandatory |
| packages/shared-types | Zod 3.22+, TypeScript 5.3+ strict mode | Shared-First Rule: All schemas defined here before any implementation |
| packages/ui | Shadcn/UI, Radix UI primitives | Copy-paste components into workspace; no external dependency |

### 3.3 Database Schema & Security
Implement the following tables with exact columns and constraints in packages/database/src/schema.ts:

```typescript
// Core schema definition (must be implemented verbatim)
export const tenants = pgTable('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  tin: varchar('tin', { length: 12 }).notNull().unique(),
  registeredName: text('registered_name').notNull(),
  subscriptionTier: text('subscription_tier').notNull(),
});

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').references(() => tenants.id),
  email: text('email').notNull().unique(),
  role: text('role', { enum: ['admin', 'manager', 'accountant'] }).notNull(),
});

export const invoices = pgTable('invoices', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').references(() => tenants.id),
  documentId: text('document_id').notNull().unique(),
  jwsPayload: text('jws_payload'),
  birStatus: text('bir_status', { enum: ['draft', 'signed', 'transmitted', 'error', 'duplicate'] }).notNull(),
  ackId: text('ack_id'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const signingKeys = pgTable('signing_keys', {
  id: uuid('id').defaultRandom().primaryKey(),
  tenantId: uuid('tenant_id').references(() => tenants.id),
  kid: text('kid').notNull(),
  encryptedKey: text('encrypted_private_key').notNull(),
  publicKey: text('public_key').notNull(),
  validFrom: timestamp('valid_from').notNull(),
  validTo: timestamp('valid_to'),
});
```

**RLS Implementation**: Provide SQL migration files in packages/database/migrations enabling RLS and applying policies:

```sql
-- Enable RLS on all tables
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

-- Policy: Tenant isolation for SELECT
CREATE POLICY tenant_isolation ON invoices FOR SELECT
  USING (tenant_id IN (
    SELECT tenant_id FROM users WHERE id = auth.uid()
  ));
```

### 3.4 Cryptographic Standards
- **Signing Algorithm**: RS256 only (RSA with SHA-256). HS256 or symmetric encryption is explicitly prohibited
- **Key Format**: PEM-encoded RSA private keys (2048-bit minimum); JWS header must include kid parameter
- **Serialization**: JWS Compact Serialization format; sign exact JSON stringified payload without canonicalization
- **Key Rotation**: Support multiple active keys per tenant; select key based on invoice issueDate validity period
- **Implementation**: NestJS service in apps/api/src/bir/bir-signing.service.ts using node-jose; must be injectable and testable

### 3.5 API Contract & Type Safety
- **OpenAPI Generation**: NestJS controllers must use @--- decorators to auto-generate swagger.json
- **Client Code Generation**: Orval must be configured in apps/web/orval.config.ts to generate React Query hooks from http://localhost:3001/api-json
- **Custom Axios Instance**: Injected with Supabase JWT token; managed by Orval mutator
- **Enforcement**: Frontend must never use raw fetch or Axios; only Orval-generated hooks

## 4.0 COMPLIANCE AND REGULATORY REQUIREMENTS

### 4.1 BIR Regulatory Adherence
- **Timeliness**: Automatic enforcement of 72-hour transmission rule; watchdog service must identify invoices at 48-hour threshold via BullMQ cron job
- **Data Format**: JSON payload must conform to BIR EIS schema; validation errors must prevent signing and enqueue to csv-errors queue
- **Error Handling**: Implement mapped responses for all BIR error codes:
  - SUC001: Update status = TRANSMITTED, store ackId
  - SYN002: Signature error → status = FAILED_SIGNING, admin alert via BullMQ email-notifications queue
  - SYN003: Duplicate → status = DUPLICATE, user warning in dashboard
  - FRS001: Not found → trigger retry logic with exponential backoff
- **Certificate Management**: Interface for tenants to upload BIR-registered certificates; validate key pair consistency via node-jose upon upload

### 4.2 Data Privacy & Security
Comply with Philippine Data Privacy Act of 2012; implement AES-256 encryption at rest (PostgreSQL) and TLS 1.3 in transit

- **Zero-Trust Architecture**: NestJS backend independently verifies every request via Passport-JWT; no trust of frontend client state
- **PII Isolation**: No cross-tenant data leakage; RLS as primary enforcement; Drizzle repositories must auto-inject tenant context

## 5.0 DEVELOPMENT METHODOLOGY: GUARDRAILED VIBE CODING

### 5.1 AI-Augmented Development Environment
- **IDE**: Cursor IDE Pro with Composer and Chat features
- **System Prompt**: Implement and maintain .cursorrules file (Section 5.2) at monorepo root as the "AI Constitution"
- **Context Management**: Project structure must follow Section 2.2 exactly; AI must infer workspace boundaries
- **Code Generation**: All feature code generated via Cursor Composer must pass "Shared-First Rule" validation

### 5.2 Master .cursorrules Deliverable
The Contractor shall deliver a .cursorrules file at the monorepo root containing the exact content below. This file constitutes a contractual deliverable and must be version-controlled.

```
TaxBridge PH - Cursor AI System Rules
Role & Persona
You are a Principal Software Architect specializing in the "T3-Enterprise" stack: Next.js 15, NestJS, Drizzle ORM, and TypeScript. You value type safety, strict separation of concerns, and scalable monorepo patterns.

Monorepo Architecture
Frontend: apps/web (Next.js 15, App Router, Shadcn/UI, React Query/Orval)
Backend: apps/api (NestJS, Passport, BullMQ)
Database: packages/database (Drizzle ORM schema, migrations, Postgres.js)
Shared Types: packages/shared-types (Zod schemas, shared DTOs)

Critical Engineering Directives
1. The "Shared-First" Rule
Mandate: NEVER define a type or validation schema inside apps/api or apps/web if it is shared.
Action: Always create the Zod schema in packages/shared-types first.
Inference: Export the TypeScript type using z.infer<typeof Schema>.
Reasoning: This prevents type drift between frontend and backend.

2. Backend (NestJS) Standards
Dependency Injection: Use constructor injection for all services and repositories.
Database Access: NEVER instantiate a database client manually. Inject the DRIZZLE token from DatabaseModule.
Config: Access environment variables ONLY via @---.
Auth: Never access req.user directly. Use the custom @CurrentUser() decorator.

3. Frontend (Next.js 15) Standards
Server vs. Client: Default to Server Components. Use 'use client' strictly for components with interactivity.
API Interaction: DO NOT use fetch or axios directly. Use the generated Orval hooks (e.g., useGetInvoices).
Forms: Implement react-hook-form resolved with the Zod schema from packages/shared-types.

4. Database (Drizzle) Standards
Schema: All tables must be defined in packages/database/src/schema.
Compliance: Ensure financial fields use the numeric type (not float) to prevent precision errors.
Migrations: Do not manually edit SQL. Use drizzle-kit to generate migrations.

"Vibe Coding" Workflow
When I ask for a feature:
Analyze: Identify the necessary data model changes and Zod schemas.
Scaffold: Propose the packages/shared-types and packages/database changes first.
Implement: Only after the foundation is set, generate the NestJS Controller and Next.js Page.
```

### 5.3 Specific "Vibe Coding" Prompts (Contractual)

The following prompts must be executable by Cursor Composer and generate production-ready code:

#### Prompt 1: Scaffolding a BIR-Compliant Feature

```
I need to build the '2307 Certificate Generation' feature.
Context:
- A user needs to generate a BIR Form 2307 for a specific vendor and date range.
- This requires a new table tax_certificates with fields for certificate_number and withholding_tax_amount.
- Validation is strict: certificate_number must be a 15-character alphanumeric string.
Task:
1. Create the Zod schema in packages/shared-types.
2. Define the Drizzle schema in packages/database.
3. Create a NestJS Service method that queries relevant invoices and calculates the total withholding tax.
Follow the 'Shared-First' rule strictly.
```

#### Prompt 2: Implementing the Background Worker

```
I need to process a 'Bulk Invoice Upload' CSV for migration data.
Context:
- The file is already uploaded to storage; I have the fileKey.
- Use the csv-processing queue defined in apps/api.
Task:
Write a NestJS Processor using @---. It should:
- Extend WorkerHost.
- Stream the file from the storage service (mock the stream source).
- Use csv-parser to read rows.
- Validate each row against InvoiceRowSchema (import from shared).
- Batch insert valid rows into Drizzle (batch size: 500).
- Ensure error handling: If a row fails validation, log it to a migration_errors table but continue processing the rest.
```

## 6.0 FUNCTIONAL REQUIREMENTS

### 6.1 User Roles & Capabilities

| Role | Capabilities |
|------|--------------|
| Tenant Admin | Manage signing keys, view all invoices, configure API access, manage users, trigger bulk operations |
| Manager | View invoices, approve bulk uploads, access audit logs, generate reports |
| Accountant | Create/edit invoices, upload CSV, retry transmissions, view errors, generate certificates |

### 6.2 Core Features
- **Dashboard**: KPI cards using TanStack Table; displays Pending, Rejected, Transmitted Today, Approaching Deadline (48hr+)
- **Invoice Management**: DataTable with server-side pagination, sorting, filtering by status/date; status badges color-coded by BIR response
- **Bulk Operations**: Select multiple invoices for batch retry; enqueue to BullMQ bir-transmission queue
- **Key Rotation UI**: Upload new PEM file; NestJS service validates key pair consistency via node-jose; stores with version control
- **Audit Viewer**: Read-only view of pgaudit logs and application-level audit_logs; diff view for state changes
- **Error Remediation**: One-click retry for failed transmissions; CSV download of error batches from upload_errors table

### 6.3 Notification System
- **BullMQ Queues**: email-notifications queue for async email delivery
- **Triggers**: 48-hour deadline proximity, transmission failures, duplicate detection, key expiration
- **Templates**: Responsive email templates using React Email

## 7.0 DELIVERABLES AND ACCEPTANCE CRITERIA

| # | Deliverable | Acceptance Criteria | Delivery Format |
|---|-------------|-------------------|----------------|
| D1 | Turborepo Monorepo | Exact structure from Section 2.2; pnpm workspaces configured; Turborepo pipeline defined; CI/CD in GitHub Actions | GitHub repository |
| D2 | Database Module | All tables in packages/database/src/schema.ts; numeric fields for financial data; RLS migrations; pgaudit enabled | TypeScript + SQL migrations |
| D3 | Shared Types Package | BirInvoiceSchema in packages/shared-types; 100% test coverage; Zod validation tests for BIR field constraints | TypeScript + Jest tests |
| D4 | NestJS API Application | DatabaseModule with DI; SupabaseStrategy with JWKS; BirSigningService with node-jose RS256; BullMQ queues configured | TypeScript + unit tests |
| D5 | CSV Ingestion Worker | BullMQ processor in apps/api/src/workers; streams from storage; batch insert with error logging; processes 50K rows <5 min | TypeScript + integration test |
| D6 | BIR API Client & Watchdog | HTTP service with rate limiting; error code mapping; cron job querying signed invoices >48hrs; enqueues transmission jobs | TypeScript + E2E test |
| D7 | Next.js Frontend | App Router with Server Components; Orval-generated hooks; Shadcn/UI dashboard; TanStack Table; form validation with Zod | React components |
| D8 | Orval Configuration | orval.config.ts generating hooks from NestJS Swagger; custom Axios mutator with Supabase JWT | Config file + generated code |
| D9 | Security Audit Report | RLS policy verification via pgTAP; key storage encryption audit; penetration test of NestJS guards | PDF report + test scripts |
| D10 | Test Suite | Unit tests (Zod, crypto, Drizzle repos); Integration tests (RLS, BullMQ); E2E tests (CSV upload → transmission) | Jest + Playwright |
| D11 | DevOps Infrastructure | docker-compose.yml for local dev; multi-stage Dockerfiles for API/Web; Turborepo prune in CI/CD | YAML files + GitHub Actions |
| D12 | Documentation | API docs (Swagger), monorepo onboarding guide, key rotation SOP, BullMQ monitoring guide | Markdown in /docs |

Acceptance Threshold: All critical path features (D3, D4, D5, D6) must pass 100% of test cases. Non-critical UI features (D7) may have ≤5% cosmetic defects. Security audit (D9) must have zero high-severity vulnerabilities. Performance benchmark: 10K invoices/hour throughput.

## 8.0 PROJECT TIMELINE AND MILESTONES

### Phase 1: Monorepo Foundation (Weeks 1-4)
- M1.1: Turborepo setup, pnpm workspaces, .cursorrules, CI/CD pipeline
- M1.2: packages/database schema, Drizzle configuration, RLS migrations
- M1.3: packages/shared-types Zod schemas; Jest test suite setup

### Phase 2: Backend & Compliance Engine (Weeks 5-10)
- M2.1: NestJS DatabaseModule with DI; repository pattern implementation
- M2.2: SupabaseStrategy with JWKS-RSA; RBAC Guards; BirSigningService with node-jose
- M2.3: BullMQ queue setup (csv-import, bir-transmission, email-notifications); Docker Compose for Redis

### Phase 3: Ingestion & Transmission (Weeks 11-14)
- M3.1: CSV streaming worker with PapaParse; batch insert logic; error logging to upload_errors
- M3.2: BIR API client with error code mapping; rate limiter; retry logic
- M3.3: Watchdog cron job; 48-hour query; alert enqueuing

### Phase 4: Frontend & Integration (Weeks 15-18)
- M4.1: Next.js App Router; Supabase Auth client; Orval configuration
- M4.2: Dashboard KPIs; TanStack Table; Shadcn/UI components
- M4.3: Form integration with react-hook-form + Zod; file upload to storage

### Phase 5: Hardening & Deployment (Weeks 19-22)
- M5.1: Security audit; pgTAP tests for RLS; penetration testing
- M5.2: Performance testing; BullMQ concurrency tuning; load testing with k6
- M5.3: Production Docker builds; Vercel deployment for apps/web; ECS/Cloud Run for apps/api
- M5.4: Beta user onboarding (5 pilot tenants)

Go-Live Target: October 15, 2025 (14-month voluntary adoption window)

## 9.0 RESOURCE REQUIREMENTS

### 9.1 Personnel
- Principal Architect: 1 FTE (Monorepo design, NestJS, Drizzle, cryptography)
- Full-Stack Developer: 2 FTE (AI-assisted coding in Cursor, shared package ownership)
- DevOps Engineer: 1 FTE (Docker, Turborepo CI/CD, Vercel, Supabase)
- QA Engineer: 1 FTE (Automated testing, RLS verification, performance benchmarking)
- BIR Compliance Officer: 0.25 FTE (Regulatory interpretation, error code validation)

### 9.2 Infrastructure
- **Development**: Supabase Pro tier (PostgreSQL + Auth), Vercel Pro tier, GitHub Team, Redis Cloud
- **Production**: Supabase Enterprise (pgaudit), Vercel Enterprise (Edge Network), AWS S3/Glacier for archival
- **Local**: Docker Desktop; redis:7-alpine; postgres:15-alpine

### 9.3 AI Tools & Licenses
- Cursor IDE Pro licenses for all developers
- Claude 3.5 Sonnet API access for advanced Composer features
- Orval license for OpenAPI generation

## 10.0 GOVERNANCE AND REPORTING

### 10.1 Project Governance
- Steering Committee: Finance, IT, Legal stakeholders; bi-weekly reviews; go/no-go phase gates
- Technical Review Board: Reviews all schema changes in packages/shared-types; RLS policy modifications; cryptographic code
- Daily Standups: Development team sync; AI-generated code review checklist; impediments log

### 10.2 Reporting Requirements
- **Weekly**: Progress vs. milestones; AI vs. manual code ratio; Turborepo cache hit rate; test coverage
- **Monthly**: Security scan (Snyk, trivy); performance benchmarks (API latency, BullMQ throughput); BIR regulation impact assessment
- **Phase Gates**: Formal acceptance review with D1-D4 deliverables before proceeding to Phase 3

## 11.0 ACCEPTANCE TESTING

### 11.1 Test Scenarios
- **Cryptographic Accuracy**: Sign 1,000 invoices with known key; verify signatures externally using BIR public key validator; 100% success rate
- **RLS Enforcement**: Run pgTAP tests ensuring user cannot query cross-tenant data; SQL injection attempts blocked at database level
- **72-Hour Compliance**: Create invoice record at NOW() - 71 hours; watchdog cron must detect, enqueue transmission job, send email alert within 1 hour
- **Bulk Ingestion**: Upload 50,000-record CSV (10MB); worker must complete processing in <5 minutes with <0.1% error rate; memory usage must not exceed 512MB
- **Error Recovery**: Inject SYN002 error during transmission; system must mark FAILED_SIGNING, log to audit_logs, prevent retry with same payload, trigger admin notification

### 11.2 Performance Benchmarks
- **Throughput**: 10,000 invoices transmitted per hour via BullMQ bir-transmission queue
- **Latency**: Dashboard load <2 seconds; API signing endpoint <500ms; CSV row validation <1ms/row
- **Availability**: 99.9% uptime (API and Web); BullMQ worker auto-restart on failure
- **Scalability**: Support 100+ concurrent tenants; database connection pool max 10 per tenant replica

## 12.0 RISK MANAGEMENT

| Risk | Mitigation | Owner |
|------|------------|-------|
| BIR schema changes | Zod schemas in packages/shared-types; versioned API; weekly regression tests | Architect |
| Key compromise | Immediate key revocation workflow; AES-256 encrypted key storage; separate KMS | DevOps |
| RLS misconfiguration | pgTAP tests for every policy; peer review required; block PR if tests fail | QA Engineer |
| AI-generated insecure code | .cursorrules enforcement; human review of all crypto/RLS code; SonarQube scan | All Developers |
| BullMQ worker failure | Sandboxed processors; separate deployment for workers; Redis persistence enabled | DevOps |
| Rate limiting by BIR | Exponential backoff strategy; queue-based architecture; circuit breaker pattern | Lead Developer |
| Monorepo complexity | Strict workspace boundaries; Turborepo pipeline visualization; onboarding docs | Principal Architect |

## 13.0 POST-IMPLEMENTATION SUPPORT

### 13.1 Warranty Period
90 days post-go-live with bug-fix SLA:

- Critical (security, data loss): 24 hours
- High (transaction failure): 48 hours
- Medium (UI defects): 5 business days

### 13.2 Maintenance
- Monthly security patches for NestJS, Next.js, Drizzle; Snyk vulnerability monitoring
- Quarterly BIR API compatibility updates; regression test suite execution
- Annual key rotation audit; disaster recovery drill; performance tuning

### 13.3 Knowledge Transfer
- Handover session: Cursor workflow, .cursorrules maintenance, "Shared-First" development
- Documentation: Monorepo contribution guide, adding new BullMQ queues, Drizzle migration SOP
- Code walkthrough: NestJS module architecture, RLS enforcement patterns, BullMQ worker patterns

## 14.0 CONTRACTUAL TERMS

### 14.1 Intellectual Property
All code, documentation, monorepo structure, and schemas become exclusive property of the Client upon acceptance. Contractor must purge all copies post-warranty.

### 14.2 Regulatory Indemnity
Contractor warrants that the system generates BIR-compliant submissions per RR 8-2022. Contractor bears remediation costs for non-compliance attributable to code defects (excluding BIR API behavioral changes).

### 14.3 AI Code Liability
AI-generated code must comply with same security and compliance standards as manual code. Contractor remains fully liable for all deliverables regardless of generation method. All AI-generated cryptographic and RLS code requires manual code review signature.

### 14.4 Performance Guarantee
System must achieve 10K invoices/hour throughput in production environment during load testing, or Contractor performs optimization at no additional cost.

---

**Prepared By**: [Your Organization]  
**Date**: December 2, 2025  
**Version**: 2.0 (Hybrid Architecture)  
**Classification**: Public - For Procurement and Development Use
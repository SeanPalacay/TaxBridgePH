import { pgTable, uuid, text, timestamp, pgEnum, decimal, jsonb, varchar } from "drizzle-orm/pg-core";

// ==============================================
// ENUMS
// ==============================================

// Invoice status enum
export const invoiceStatusEnum = pgEnum("invoice_status", [
  "DRAFT",
  "SIGNED",
  "QUEUED",
  "TRANSMITTED",
  "FAILED",
]);

// BIR transmission status enum
export const birStatusEnum = pgEnum("bir_status", [
  "PENDING",
  "SUBMITTED",
  "ACCEPTED",
  "ERROR",
  "REJECTED",
  "DUPLICATE",
]);

// User role enum (TOR Section 6.1)
export const userRoleEnum = pgEnum("user_role", [
  "admin",
  "manager",
  "accountant",
]);

// Subscription tier enum
export const subscriptionTierEnum = pgEnum("subscription_tier", [
  "free",
  "pro",
  "enterprise",
]);

// ==============================================
// TENANTS TABLE (TOR Section 3.3)
// ==============================================
export const tenants = pgTable("tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  tin: varchar("tin", { length: 15 }).notNull().unique(), // BIR TIN format: 000-000-000-00000
  registeredName: text("registered_name").notNull(),
  subscriptionTier: subscriptionTierEnum("subscription_tier").notNull().default("free"),
  // Contact information
  email: text("email"),
  phone: text("phone"),
  address: text("address"),
  // Metadata
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// USERS TABLE (TOR Section 3.3 - Updated)
// ==============================================
export const users = pgTable("users", {
  id: uuid("id").primaryKey(), // Maps to Supabase auth.users.id (no defaultRandom)
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  email: text("email").notNull().unique(),
  role: userRoleEnum("role").notNull().default("accountant"),
  // Profile
  displayName: text("display_name"),
  avatarUrl: text("avatar_url"),
  // Status
  isActive: text("is_active").default("true"), // true/false as text for RLS compatibility
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  // Metadata
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// INVOICES TABLE
// ==============================================
export const invoices = pgTable("invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  invoiceNumber: text("invoice_number").notNull(),
  issueDate: timestamp("issue_date", { withTimezone: true }).notNull(),
  // Seller info
  sellerTin: text("seller_tin").notNull(),
  sellerName: text("seller_name"),
  sellerBranchCode: text("seller_branch_code"),
  // Buyer info
  buyerTin: text("buyer_tin").notNull(),
  buyerName: text("buyer_name"),
  // Line items
  items: jsonb("items").notNull().$type<Array<{
    description: string;
    quantity: string;
    unitPrice: string;
    amount: string;
    taxCode?: string; // V01, V02, E01
    vat?: string;
  }>>(),
  // Amounts (stored as decimal for precision - TOR Section 3.2)
  totalAmount: decimal("total_amount", { precision: 12, scale: 2 }).notNull(),
  vatAmount: decimal("vat_amount", { precision: 12, scale: 2 }),
  netAmount: decimal("net_amount", { precision: 12, scale: 2 }), // Net sales before VAT
  // Tax and branch codes
  taxCode: text("tax_code"), // Default tax code for invoice (V01, V02, E01)
  branchCode: text("branch_code"), // Seller branch code
  // Status
  status: invoiceStatusEnum("status").notNull().default("DRAFT"),
  birStatus: birStatusEnum("bir_status").default("PENDING"),
  // JWS Signing
  jwsSignature: text("jws_signature"),
  jwsPayload: jsonb("jws_payload").$type<Record<string, any>>(),
  signingKeyId: uuid("signing_key_id").references(() => signingKeys.id),
  // BIR Response
  documentId: text("document_id"),
  ackId: text("ack_id"), // BIR acknowledgement ID (TOR Section 3.3)
  errorCode: text("error_code"), // SYN002, SYN003, FRS001, etc.
  errorMessage: text("error_message"),
  retryCount: text("retry_count").default("0"),
  // Timestamps
  transmittedAt: timestamp("transmitted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// SIGNING KEYS TABLE (Updated with tenant reference)
// ==============================================
export const signingKeys = pgTable("signing_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  kid: text("kid").notNull(), // Key ID for JWS header
  // Key material (encrypted at rest)
  encryptedPrivateKey: text("encrypted_private_key").notNull(), // AES-256 encrypted PEM
  publicKey: text("public_key").notNull(), // PEM format for sharing with BIR
  publicKeyJwk: jsonb("public_key_jwk").notNull().$type<{
    kty: string;
    use: string;
    kid: string;
    alg: string;
    n: string;
    e: string;
  }>(),
  fingerprint: text("fingerprint").notNull(), // SHA-256 fingerprint for identification
  // Validity period (TOR Section 3.4)
  validFrom: timestamp("valid_from", { withTimezone: true }).notNull(),
  validTo: timestamp("valid_to", { withTimezone: true }),
  // Status
  validationStatus: text("validation_status").notNull().default("PENDING"), // PENDING, VALID, INVALID, REVOKED
  isActive: text("is_active").default("false"), // Only one active key per tenant
  // Storage
  storageUrl: text("storage_url"), // Supabase Storage URL for backup
  // Metadata
  uploadedBy: uuid("uploaded_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// UPLOAD JOBS TABLE
// ==============================================
export const uploadJobs = pgTable("upload_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  bullmqJobId: text("bullmq_job_id").notNull().unique(),
  fileKey: text("file_key").notNull(),
  fileName: text("file_name").notNull(),
  status: text("status").notNull().default("PENDING"), // PENDING, PROCESSING, COMPLETED, FAILED
  // Progress tracking
  totalRows: text("total_rows"),
  processedRows: text("processed_rows").default("0"),
  validRows: text("valid_rows").default("0"),
  invalidRows: text("invalid_rows").default("0"),
  insertedCount: text("inserted_count").default("0"),
  // Error reporting
  errorReportUrl: text("error_report_url"),
  errors: jsonb("errors").$type<Array<{
    row: number;
    error: string;
    rawData: Record<string, string>;
  }>>(),
  // Timestamps
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  uploadedBy: uuid("uploaded_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// AUDIT LOGS TABLE (TOR Section 2.4)
// ==============================================
export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  // Target entity
  invoiceId: uuid("invoice_id").references(() => invoices.id),
  signingKeyId: uuid("signing_key_id").references(() => signingKeys.id),
  // Action details
  action: text("action").notNull(), // invoice_created, invoice_signed, invoice_transmitted, key_uploaded, key_rotated, etc.
  actionType: text("action_type"), // create, update, delete, sign, transmit
  // State diff (immutable audit trail)
  oldState: jsonb("old_state").$type<Record<string, any>>(),
  newState: jsonb("new_state").$type<Record<string, any>>(),
  details: jsonb("details").$type<Record<string, any>>(),
  // Actor
  performedBy: uuid("performed_by").references(() => users.id),
  actorEmail: text("actor_email"),
  actorRole: text("actor_role"),
  // Request context
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  // Timestamp (immutable)
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// ARCHIVE REQUESTS TABLE (10-year retention - TOR)
// ==============================================
export const archiveRequests = pgTable("archive_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  requestId: text("request_id").notNull().unique(),
  archiveKey: text("archive_key").notNull(),
  year: text("year").notNull(),
  quarter: text("quarter"),
  status: text("status").notNull().default("REQUESTED"), // REQUESTED, IN_PROGRESS, AVAILABLE, EXPIRED, FAILED
  storageClass: text("storage_class").notNull().default("GLACIER"),
  restoreExpiry: timestamp("restore_expiry", { withTimezone: true }),
  downloadUrl: text("download_url"),
  requestedBy: uuid("requested_by").references(() => users.id).notNull(),
  requestedAt: timestamp("requested_at", { withTimezone: true }).defaultNow().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// USER SETTINGS TABLE
// ==============================================
export const userSettings = pgTable("user_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id).notNull().unique(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  // Notification preferences (USER_STORIES NOTIF-05)
  notifyDeadlineWarning: text("notify_deadline_warning").default("true"),
  notifyTransmissionFailure: text("notify_transmission_failure").default("true"),
  notifyKeyExpiry: text("notify_key_expiry").default("true"),
  notifyDuplicateError: text("notify_duplicate_error").default("true"),
  notificationChannels: jsonb("notification_channels").default('["email", "in-app"]').$type<string[]>(),
  // Localization (USER_STORIES SETT-03)
  language: text("language").default("en"), // en, fil
  timezone: text("timezone").default("Asia/Manila"),
  // Preferences
  preferences: jsonb("preferences").$type<Record<string, any>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// TENANT SETTINGS TABLE (Admin only - USER_STORIES SETT-04)
// ==============================================
export const tenantSettings = pgTable("tenant_settings", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull().unique(),
  // System defaults (USER_STORIES SETT-05)
  defaultBranchCode: text("default_branch_code"),
  defaultTaxCode: text("default_tax_code").default("V01"),
  // BullMQ configuration
  bullmqConcurrencyLimit: text("bullmq_concurrency_limit").default("10"),
  // BIR API configuration (USER_STORIES TRAN-03)
  birApiEndpoint: text("bir_api_endpoint"),
  birApiKey: text("bir_api_key"), // Encrypted
  birSandboxMode: text("bir_sandbox_mode").default("true"),
  // Retention policy
  hotStorageDays: text("hot_storage_days").default("365"),
  // Other settings
  settings: jsonb("settings").$type<Record<string, any>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// NOTIFICATIONS TABLE (In-app notifications)
// ==============================================
export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  userId: uuid("user_id").references(() => users.id).notNull(),
  // Content
  type: text("type").notNull(), // deadline_warning, transmission_failed, key_expiry, duplicate_error
  title: text("title").notNull(),
  message: text("message").notNull(),
  // Related entity
  invoiceId: uuid("invoice_id").references(() => invoices.id),
  signingKeyId: uuid("signing_key_id").references(() => signingKeys.id),
  // Status
  isRead: text("is_read").default("false"),
  readAt: timestamp("read_at", { withTimezone: true }),
  // Action
  actionUrl: text("action_url"),
  actionLabel: text("action_label"),
  // Metadata
  metadata: jsonb("metadata").$type<Record<string, any>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// TRANSMISSION QUEUE TABLE (For BIR API tracking)
// ==============================================
export const transmissionQueue = pgTable("transmission_queue", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  invoiceId: uuid("invoice_id").references(() => invoices.id).notNull(),
  bullmqJobId: text("bullmq_job_id").notNull().unique(),
  // Status
  status: text("status").notNull().default("PENDING"), // PENDING, PROCESSING, COMPLETED, FAILED
  priority: text("priority").default("normal"), // urgent, normal, low
  // Retry tracking
  attempts: text("attempts").default("0"),
  maxAttempts: text("max_attempts").default("3"),
  lastError: text("last_error"),
  nextRetryAt: timestamp("next_retry_at", { withTimezone: true }),
  // Timestamps
  queuedAt: timestamp("queued_at", { withTimezone: true }).defaultNow().notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

// ==============================================
// API KEYS TABLE (For ERP integration)
// ==============================================
export const apiKeys = pgTable("api_keys", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenants.id).notNull(),
  // Key info
  name: text("name").notNull(),
  keyHash: text("key_hash").notNull(), // SHA-256 hash of the key
  keyPrefix: text("key_prefix").notNull(), // First 8 chars for display
  // Permissions
  permissions: jsonb("permissions").$type<string[]>().default([]),
  // Status
  isActive: text("is_active").default("true"),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  // Rate limiting
  rateLimit: text("rate_limit").default("1000"), // Requests per hour
  // Metadata
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

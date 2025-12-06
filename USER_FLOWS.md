# TaxBridge PH — User Flows

This document outlines the primary end-to-end user flows, the key steps users take, and the associated wireframe surfaces to consider during design and development.

## 1. Authentication & Onboarding Flow

### User Journey
1. Open TaxBridge PH web app
2. Enter email and password to log in via Supabase Auth
3. Complete multi-factor authentication (if enabled by Tenant Admin)
4. For first-time Tenant Admin: Register organization with BIR TIN and registered name
5. Upload initial BIR-registered RSA private key (PEM format)
6. Validate key pair consistency via system test
7. Access the compliance dashboard upon success

### Wireframe Targets
- Login Screen (email/password with MFA prompt)
- Organization Registration Form (TIN, registered name validation)
- Key Upload Dialog (PEM file selection, drag-and-drop zone)
- Key Validation Test Screen (success/error feedback, key pair match status)
- Compliance Dashboard (KPI cards, invoice status summary)

## 2. Cryptographic Key Management Flow

### User Journey
1. Navigate to Settings → Key Management from dashboard sidebar
2. View list of active and expired keys with validity dates
3. Initiate key rotation by uploading new PEM file
4. System validates key pair consistency (private + public match)
5. Set valid_from date and optional valid_to for the new key version
6. Confirm key activation; old key is deprecated but retained for historical invoices
7. Receive confirmation and view updated key version history

### Wireframe Targets
- Key Management List View (kid, valid_from/valid_to, status badges)
- Key Upload & Validation Form (file input, test button, loading spinner)
- Key Version History Timeline (deprecated vs. active keys)
- Confirmation Modal ("Activate new key? This will affect future invoices.")
- Notification Toast ("Key 'kid_2025_01' successfully activated")

## 3. Manual Invoice Creation & Transmission Flow

### User Journey
1. From dashboard, click "New Invoice" button
2. Fill multi-step form: Seller/Buyer details (TIN, registered name, branch code)
3. Add line items with description, quantity, unit price, tax code (V01/V02/E01)
4. System validates data against BirInvoiceSchema in real-time (Zod)
5. Review monetary summary (net sales, VAT amount, grand total)
6. Click "Sign & Queue" → system generates JWS using node-jose (RS256)
7. Invoice status changes to "Signed" and enters transmission queue
8. View status update to "Transmitted" with BIR ackId upon success

### Wireframe Targets
- New Invoice Form (multi-step, client-side Zod validation errors)
- Line Items Repeater Component (add/remove rows, tax code dropdown)
- Invoice Preview Screen (read-only summary before signing)
- Signing Progress Indicator (JWS generation, queue submission)
- Invoice Detail View (ackId, BIR response code, timestamp)

## 4. Bulk CSV Upload & Processing Flow

### User Journey
1. Navigate to Bulk Upload section from dashboard
2. Click "Select CSV File" or drag-and-drop file into upload zone
3. System validates file size (< 10MB) and headers against template
4. Frontend requests pre-signed URL from NestJS API
5. File uploads directly to Supabase Storage (bypasses API)
6. Frontend triggers BullMQ job with fileKey; receives jobId
7. Monitor real-time processing progress bar (processed/total rows)
8. View completion summary: success count, error count
9. Download error report CSV for failed rows with specific validation messages
10. Re-upload corrected rows or proceed to transmit valid invoices

### Wireframe Targets
- CSV Upload Zone (drag-and-drop, file size limit, template download link)
- Upload Progress Modal (direct-to-storage progress, job enqueue status)
- Processing Monitor Screen (real-time row counter, ETA, cancel button)
- Bulk Upload Results Dashboard (success/error metrics, action buttons)
- Error Report Table (row number, error message, raw data, download CSV)

## 5. Compliance Monitoring & Deadline Management Flow

### User Journey
1. Land on Compliance Dashboard after login
2. View KPI cards: "Pending Transmission (127)", "Rejected (3)", "Approaching Deadline (12)"
3. Click "Approaching Deadline" card → filtered list shows invoices created 48+ hours ago
4. Select all invoices and click "Transmit Now" (batches to BullMQ)
5. Receive immediate alert if any invoices exceed 72-hour rule (red flag)
6. Receive email notification for deadline proximity (configurable at 24hr, 48hr)
7. Drill down into specific invoice to view BIR error details (e.g., SYN002 invalid signature)

### Wireframe Targets
- Compliance Dashboard (KPI cards, color-coded status badges, alert banner)
- Filtered Invoice DataTable (pre-filtered by "Approaching Deadline")
- Deadline Alert Modal ("3 invoices exceed 72-hour limit!")
- Notification Center (push, email, in-app settings)
- BIR Error Detail Panel (error code, description, resolution steps)

## 6. Transmission Error Handling & Remediation Flow

### User Journey
1. Dashboard shows "Rejected (5)" badge on KPI card
2. Navigate to Invoice DataTable → filter by Status = "Error"
3. Click on invoice with SYN002 (signature error) to view details
4. System suggests: "Key mismatch detected. Check if key was rotated after signing."
5. If data corruption: Edit draft, re-sign with valid key, re-transmit
6. If BIR API issue: Select invoice → click "Retry Transmission" → enqueues to BullMQ
7. Monitor retry progress in Transmission Queue status page
8. Receive notification when retry succeeds (status → "Transmitted")

### Wireframe Targets
- Error Invoice List View (filter preset, error code column)
- Error Detail Screen (BIR response, suggested fix, "Retry" button)
- Transmission Queue Monitor (BullMQ job status, retry count, logs)
- Retry Confirmation Dialog ("This will re-sign and re-transmit. Continue?")
- Success Notification (toast + email confirmation)

## 7. Audit Trail & Reporting Flow

### User Journey
1. Navigate to Audit Logs from dashboard sidebar (Tenant Admin only)
2. Select date range (e.g., last 30 days) and filter by action type ("transmission", "key_rotation")
3. View immutable log entries: actor (user), timestamp, old_state → new_state diff
4. Click "Export" to download audit report PDF for BIR audit preparation
5. For historical data, request archive retrieval from S3 Glacier (10-year retention)
6. Receive email when archived invoice batch is ready for download

### Wireframe Targets
- Audit Log Viewer (filterable by date, user, action; read-only)
- State Diff Modal (JSON diff view showing what changed on invoice)
- Export Report Dialog (date range picker, format selection: PDF/CSV)
- Archive Retrieval Request Form (year, quarter selection)
- Archive Download Screen (temporary signed URL, expiry countdown)

## 8. Settings & Configuration Flow

### User Journey
1. Access Settings from dashboard user menu
2. Navigate to Notification Preferences → toggle email alerts for "Deadline Warning" and "Transmission Failure"
3. Go to Language Settings → switch interface to Filipino → immediate UI update
4. As Tenant Admin, configure BullMQ concurrency limits based on invoice volume
5. Set default values for branch code and tax codes to speed up manual entry
6. Save settings; changes apply immediately to all users in tenant

### Wireframe Targets
- Settings Navigation Sidebar (categorized: Profile, Notifications, Language, System)
- Notification Preferences Panel (toggle switches per event type)
- Language Selector (radio buttons: English/Filipino with instant preview)
- System Configuration Form (concurrency limit input, default values)
- Save Confirmation Toast ("Settings saved successfully")

## Implementation Notes

- Align each flow with corresponding user stories (USER_STORIES.md) to ensure full coverage during design reviews and sprint planning in the Turborepo pipeline.
- Document entry and exit conditions for every screen during UX specification to keep cross-platform behavior consistent between Next.js frontend and NestJS API responses.
- Surface dependencies (authentication, BullMQ queues, Drizzle repositories, Supabase RLS) early when sequencing development tasks to respect the monorepo dependency graph.
- Use the "Shared-First" rule to ensure Zod schemas in packages/shared-types are finalized before generating Orval hooks or Drizzle migrations.
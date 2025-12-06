# TaxBridge PH — User Stories

This document captures the current high-level user stories grouped by product pillars. Each story follows the format "As a [role], I want [capability], so that [benefit]" and highlights the relevant app surfaces.

## Authentication & Authorization

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| AUTH-01 | Tenant User | Log in securely with Supabase Auth and email/password | Access my organization's tax data safely | Login Page, Password Reset |
| AUTH-02 | Tenant Admin | Configure multi-factor authentication for all users | Protect sensitive taxpayer information and cryptographic keys | MFA Setup, Security Settings |
| AUTH-03 | Tenant Admin | Invite team members and assign roles (Admin, Manager, Accountant) | Control access to invoices, keys, and audit logs based on job function | User Management, Role Assignment |
| AUTH-04 | All Users | Use single sign-on (SSO) via Supabase JWT across Next.js and NestJS | Seamless experience between frontend and API without re-authenticating | Dashboard (auto-authenticated) |

## Tenant & Organization Management

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| TENANT-01 | Tenant Admin | Register organization with BIR TIN and registered name | Establish legal entity for BIR compliance submissions | Organization Setup, TIN Validation |
| TENANT-02 | Tenant Admin | View and update subscription tier and billing details | Manage SaaS costs and feature access | Billing Settings, Subscription Panel |
| TENANT-03 | Tenant Admin | Manage API access tokens for ERP integration | Enable secure programmatic data ingestion | API Keys Management, Token Generation |
| TENANT-04 | All Users | View organization profile and compliance status | Understand current subscription and regulatory readiness | Organization Dashboard |

## Key & Certificate Management

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| KEY-01 | Tenant Admin | Upload BIR-registered RSA private key (PEM format) | Enable JWS signing of invoices for EIS submission | Key Upload, File Validation |
| KEY-02 | Tenant Admin | Validate uploaded key pair consistency (private + public key match) | Prevent transmission failures due to cryptographic mismatches | Key Validation Test, Success/Error Feedback |
| KEY-03 | Tenant Admin | Rotate keys with version control (valid_from, valid_to dates) | Maintain compliance when keys expire or are compromised | Key Rotation Wizard, Version History |
| KEY-04 | Tenant Admin | Delete or revoke deprecated keys | Ensure system uses only active, secure certificates | Key Revocation, Audit Log Entry |

## Invoice Management

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| INV-01 | Accountant | Create single invoice manually with real-time BIR schema validation | Submit valid invoices without syntax errors that cause BIR rejections | New Invoice Form, Zod Validation Errors |
| INV-02 | Accountant | Edit draft invoices before signing | Correct data entry mistakes before cryptographic lock-in | Invoice Draft Editor, Save as Draft |
| INV-03 | All Users | View paginated list of all invoices with sorting and filtering | Quickly find specific transactions by date, status, or customer TIN | Invoice DataTable, Filters (Date, Status, TIN) |
| INV-04 | Manager | Track invoice lifecycle status (Draft, Signed, Transmitted, Error) | Monitor compliance progress and identify bottlenecks | Status Badges, Detail View |
| INV-05 | Accountant | Retry transmission of failed invoices with one click | Recover from transient BIR API errors without re-uploading data | Retry Button, Bulk Retry Action |
| INV-06 | All Users | View BIR API response details (ackId, error codes like SYN002) | Diagnose why an invoice was rejected and take corrective action | BIR Response Panel, Error Code Lookup |

## Bulk Ingestion & Processing

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| BULK-01 | Accountant | Upload large CSV files (50,000+ rows) via direct-to-storage upload | Migrate historical data without browser memory crashes or timeouts | CSV Upload Zone, Progress Bar |
| BULK-02 | Accountant | Monitor CSV processing progress in real-time | Know when bulk data is ready for transmission | Processing Queue Status, Completion Notification |
| BULK-03 | Accountant | View detailed error report for invalid CSV rows | Identify and fix data issues without reprocessing entire file | Error Report Table, Download Error CSV |
| BULK-04 | Accountant | Re-upload corrected rows for failed records | Complete partial uploads efficiently | Retry Failed Rows, Merge with Existing Data |
| BULK-05 | Manager | Approve or reject bulk upload batches before signing | Ensure data quality and compliance before cryptographic commitment | Batch Approval Workflow, Audit Trail |

## Compliance Monitoring & Dashboard

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| COMP-01 | All Users | View dashboard KPI cards (Pending Transmission, Rejected, Approaching Deadline) | At-a-glance understanding of compliance health | Dashboard Overview, KPI Grid |
| COMP-02 | Manager | See visual alerts for invoices approaching 72-hour deadline (48hr+ threshold) | Proactively prevent late submissions and potential penalties | Deadline Alert Banner, Yellow/Red Status Flags |
| COMP-03 | Tenant Admin | Access compliance calendar showing transmission deadlines by batch | Plan bulk operations to meet regulatory timelines | Compliance Calendar, Batch Scheduling |
| COMP-04 | Manager | Filter invoices by "Status is Error" or "Date is Last 3 Days" | Quickly remediate issues and focus on recent activity | Advanced Filters, Saved Filter Views |
| COMP-05 | All Users | Search invoices by documentId, TIN, or customer name | Locate specific transactions for customer service or audit | Global Search, Search Results Table |

## Transmission & BIR Integration

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| TRAN-01 | Accountant | Trigger manual transmission of signed invoices to BIR EIS API | Control when data is sent, useful for batch processing | Transmit Button, Batch Transmit Action |
| TRAN-02 | Manager | View transmission queue status and retry failed jobs | Monitor BIR API health and reprocess queued items | BullMQ Queue Monitor, Job Details |
| TRAN-03 | Tenant Admin | Configure BIR API endpoint and authentication settings | Adapt to BIR environment changes (sandbox vs. production) | API Configuration, Environment Toggle |
| TRAN-04 | All Users | Receive in-app notification when transmission succeeds (SUC001) or fails | Immediate feedback without polling the status page | Notification Center, Toast Messages |
| TRAN-05 | Manager | View transmission analytics (success rate, average latency) | Assess system performance and identify BIR API issues | Transmission Metrics, Error Rate Charts |

## Audit Trail & Reporting

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| AUDIT-01 | Tenant Admin | View immutable audit logs of all invoice mutations (state changes) | Meet 10-year retention requirement and prove non-repudiation | Audit Log Viewer, Timestamped Entries |
| AUDIT-02 | Manager | Filter audit logs by user, action type, or date range | Investigate specific incidents or user activity | Audit Filters, Export Log |
| AUDIT-03 | Tenant Admin | Download archive of old invoices moved to cold storage (S3 Glacier) | Retrieve historical data for BIR audit or legal purposes | Archive Retrieval, Download Link |
| AUDIT-04 | All Users | View pgaudit database-level logs for compliance verification | Provide tamper-evident logging for regulatory audits | Database Audit Panel (read-only) |
| AUDIT-05 | Manager | Generate compliance reports (transmitted invoices by period) | Prepare documentation for BIR or internal review | Report Generator, PDF Download |

## Notifications & Alerts

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| NOTIF-01 | All Users | Receive email alert when invoice approaches 48-hour deadline | Prevent late submission and potential penalties | Email Template, Notification Settings |
| NOTIF-02 | Accountant | Get push notification when bulk CSV processing completes | Know when data is ready for review and transmission | Push Notification, In-App Toast |
| NOTIF-03 | Tenant Admin | Receive alert when cryptographic key is about to expire | Proactively rotate keys to avoid transmission failures | Key Expiry Alert, Renewal Reminder |
| NOTIF-04 | Manager | Get notified when BIR returns duplicate document error (SYN003) | Quickly resolve data conflicts with the tax authority | Duplicate Error Alert, Resolution Workflow |
| NOTIF-05 | All Users | Manage notification preferences (email, SMS, in-app) by event type | Control communication channels and frequency | Notification Settings, Preference Toggles |

## Settings & Configuration

| ID | Role | Capability | Benefit | Key Screens |
|---|---|---|---|---|
| SETT-01 | Tenant Admin | Configure Row Level Security (RLS) policies for custom roles | Extend beyond default roles for fine-grained access control | RLS Policy Editor, SQL Validation |
| SETT-02 | Tenant Admin | Set up data retention policies (hot storage duration) | Balance cost vs. compliance for 10-year requirement | Retention Settings, S3 Glacier Configuration |
| SETT-03 | All Users | Switch between English and Filipino language interfaces | Navigate the app in preferred language for better usability | Language Selector (Settings) |
| SETT-04 | Tenant Admin | Configure BullMQ concurrency limits and retry strategies | Optimize worker performance based on tenant volume | Queue Configuration, Concurrency Slider |
| SETT-05 | Accountant | Set default values for branch code and tax codes (V01, V02, E01) | Speed up manual invoice entry with pre-filled values | Default Values Form, Template Management |
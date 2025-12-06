-- ============================================
-- Performance Optimization for RLS Policies
-- ============================================
-- Run this to fix performance warnings from Supabase linter

-- ============================================
-- FIX 1: Optimize auth.uid() calls
-- ============================================
-- Wrap auth.uid() in (select ...) to evaluate once per query, not per row

-- Drop all existing policies
DROP POLICY IF EXISTS "Users can view own tenant invoices" ON invoices;
DROP POLICY IF EXISTS "Users can insert own tenant invoices" ON invoices;
DROP POLICY IF EXISTS "Users can update own tenant invoices" ON invoices;
DROP POLICY IF EXISTS "Users can view own tenant archive requests" ON archive_requests;
DROP POLICY IF EXISTS "Users can manage own settings" ON user_settings;
DROP POLICY IF EXISTS "Users can update own record" ON users;
DROP POLICY IF EXISTS "Tenant admins can read own tenant audit logs" ON audit_logs;
DROP POLICY IF EXISTS "Tenant admins can manage tenant settings" ON tenant_settings;

-- Re-create with optimized auth.uid() calls

-- INVOICES
CREATE POLICY "Users can view own tenant invoices"
ON invoices FOR SELECT
TO authenticated
USING (tenant_id = (select auth.uid())::text);

CREATE POLICY "Users can insert own tenant invoices"
ON invoices FOR INSERT
TO authenticated
WITH CHECK (tenant_id = (select auth.uid())::text);

CREATE POLICY "Users can update own tenant invoices"
ON invoices FOR UPDATE
TO authenticated
USING (tenant_id = (select auth.uid())::text);

-- ARCHIVE REQUESTS
CREATE POLICY "Users can view own tenant archive requests"
ON archive_requests FOR SELECT
TO authenticated
USING (tenant_id = (select auth.uid())::text);

-- USER SETTINGS
CREATE POLICY "Users can manage own settings"
ON user_settings FOR ALL
TO authenticated
USING (user_id = (select auth.uid())::text)
WITH CHECK (user_id = (select auth.uid())::text);

-- USERS
CREATE POLICY "Users can update own record"
ON users FOR UPDATE
TO authenticated
USING (id = (select auth.uid()));

-- AUDIT LOGS (with app_metadata role check)
CREATE POLICY "Tenant admins can read own tenant audit logs"
ON audit_logs FOR SELECT
TO authenticated
USING (
  tenant_id = (select auth.uid())::text
  AND ((select auth.jwt()) -> 'app_metadata' ->> 'role' IN ('admin', 'tenant_admin'))
);

-- TENANT SETTINGS (with app_metadata role check)
CREATE POLICY "Tenant admins can manage tenant settings"
ON tenant_settings FOR ALL
TO authenticated
USING (
  tenant_id = (select auth.uid())::text
  AND ((select auth.jwt()) -> 'app_metadata' ->> 'role' IN ('admin', 'tenant_admin'))
)
WITH CHECK (
  tenant_id = (select auth.uid())::text
  AND ((select auth.jwt()) -> 'app_metadata' ->> 'role' IN ('admin', 'tenant_admin'))
);

-- ============================================
-- FIX 2: Add indexes for foreign keys
-- ============================================

-- Index on audit_logs.invoice_id for faster lookups
CREATE INDEX IF NOT EXISTS idx_audit_logs_invoice_id ON audit_logs(invoice_id);

-- Additional performance indexes
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_id ON invoices(tenant_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
CREATE INDEX IF NOT EXISTS idx_invoices_bir_status ON invoices(bir_status);
CREATE INDEX IF NOT EXISTS idx_invoices_issue_date ON invoices(issue_date);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_id ON audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_archive_requests_tenant_id ON archive_requests(tenant_id);
CREATE INDEX IF NOT EXISTS idx_user_settings_user_id ON user_settings(user_id);
CREATE INDEX IF NOT EXISTS idx_tenant_settings_tenant_id ON tenant_settings(tenant_id);

-- Composite index for common query patterns
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_status_date 
ON invoices(tenant_id, status, issue_date DESC);

CREATE INDEX IF NOT EXISTS idx_invoices_tenant_bir_status 
ON invoices(tenant_id, bir_status, created_at DESC);

-- ============================================
-- VERIFICATION
-- ============================================

-- Verify indexes were created
SELECT 
  tablename,
  indexname,
  indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename IN (
    'invoices', 'audit_logs', 'archive_requests', 
    'user_settings', 'tenant_settings'
  )
ORDER BY tablename, indexname;

-- Verify policies are optimized
SELECT 
  schemaname,
  tablename,
  policyname,
  qual  -- Should show (SELECT auth.uid()) instead of auth.uid()
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('invoices', 'audit_logs', 'archive_requests', 'user_settings', 'users', 'tenant_settings')
ORDER BY tablename, policyname;


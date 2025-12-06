-- ============================================
-- TaxBridge PH - Row Level Security Policies
-- ============================================
-- Run this SQL in Supabase SQL Editor to enable RLS and secure all tables
-- Based on TOR Section 3.3 and Section 2.4

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Function to get current user's tenant_id from the users table
CREATE OR REPLACE FUNCTION get_user_tenant_id()
RETURNS uuid AS $$
  SELECT tenant_id FROM users WHERE id = auth.uid()
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Function to get current user's role
CREATE OR REPLACE FUNCTION get_user_role()
RETURNS text AS $$
  SELECT role::text FROM users WHERE id = auth.uid()
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Function to check if user is admin
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean AS $$
  SELECT EXISTS (
    SELECT 1 FROM users 
    WHERE id = auth.uid() AND role = 'admin'
  )
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- ============================================
-- 1. TENANTS TABLE
-- ============================================

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;

-- Users can only see their own tenant
CREATE POLICY "Users can view own tenant"
ON tenants FOR SELECT
TO authenticated
USING (id = get_user_tenant_id());

-- Only service role can manage tenants (registration handled by backend)
CREATE POLICY "Service role manages tenants"
ON tenants FOR ALL
TO service_role
USING (true);

-- ============================================
-- 2. USERS TABLE
-- ============================================

ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Users can view all users in their tenant
CREATE POLICY "Users can view tenant members"
ON users FOR SELECT
TO authenticated
USING (tenant_id = get_user_tenant_id());

-- Users can update their own record
CREATE POLICY "Users can update own record"
ON users FOR UPDATE
TO authenticated
USING (id = auth.uid())
WITH CHECK (id = auth.uid());

-- Only admins can insert new users (invite)
CREATE POLICY "Admins can invite users"
ON users FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = get_user_tenant_id()
  AND is_admin()
);

-- Only admins can delete users
CREATE POLICY "Admins can remove users"
ON users FOR DELETE
TO authenticated
USING (
  tenant_id = get_user_tenant_id()
  AND is_admin()
  AND id != auth.uid() -- Cannot delete yourself
);

-- Service role has full access
CREATE POLICY "Service role manages users"
ON users FOR ALL
TO service_role
USING (true);

-- ============================================
-- 3. INVOICES TABLE
-- ============================================

ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;

-- Users can view own tenant invoices
CREATE POLICY "Users can view tenant invoices"
ON invoices FOR SELECT
TO authenticated
USING (tenant_id = get_user_tenant_id());

-- Users can insert invoices for their tenant
CREATE POLICY "Users can create invoices"
ON invoices FOR INSERT
TO authenticated
WITH CHECK (tenant_id = get_user_tenant_id());

-- Users can update own tenant invoices (not transmitted ones)
CREATE POLICY "Users can update draft invoices"
ON invoices FOR UPDATE
TO authenticated
USING (
  tenant_id = get_user_tenant_id()
  AND status IN ('DRAFT', 'SIGNED', 'FAILED')
);

-- Service role has full access (for BullMQ workers)
CREATE POLICY "Service role manages invoices"
ON invoices FOR ALL
TO service_role
USING (true);

-- ============================================
-- 4. SIGNING KEYS TABLE
-- ============================================

ALTER TABLE signing_keys ENABLE ROW LEVEL SECURITY;

-- All tenant users can read signing keys (for display)
CREATE POLICY "Users can view tenant signing keys"
ON signing_keys FOR SELECT
TO authenticated
USING (tenant_id = get_user_tenant_id());

-- Only admins can manage signing keys (KEY-01 to KEY-04)
CREATE POLICY "Admins can manage signing keys"
ON signing_keys FOR ALL
TO authenticated
USING (
  tenant_id = get_user_tenant_id()
  AND is_admin()
)
WITH CHECK (
  tenant_id = get_user_tenant_id()
  AND is_admin()
);

-- Service role has full access
CREATE POLICY "Service role manages signing keys"
ON signing_keys FOR ALL
TO service_role
USING (true);

-- ============================================
-- 5. UPLOAD JOBS TABLE
-- ============================================

ALTER TABLE upload_jobs ENABLE ROW LEVEL SECURITY;

-- Users can view own tenant upload jobs
CREATE POLICY "Users can view tenant upload jobs"
ON upload_jobs FOR SELECT
TO authenticated
USING (tenant_id = get_user_tenant_id());

-- Users can create upload jobs
CREATE POLICY "Users can create upload jobs"
ON upload_jobs FOR INSERT
TO authenticated
WITH CHECK (tenant_id = get_user_tenant_id());

-- Service role manages (BullMQ workers update status)
CREATE POLICY "Service role manages upload jobs"
ON upload_jobs FOR ALL
TO service_role
USING (true);

-- ============================================
-- 6. AUDIT LOGS TABLE (AUDIT-01 to AUDIT-04)
-- ============================================

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Only admins and managers can view audit logs
CREATE POLICY "Admins and managers can view audit logs"
ON audit_logs FOR SELECT
TO authenticated
USING (
  tenant_id = get_user_tenant_id()
  AND get_user_role() IN ('admin', 'manager')
);

-- Only service role can insert audit logs (immutable)
CREATE POLICY "Service role creates audit logs"
ON audit_logs FOR INSERT
TO service_role
WITH CHECK (true);

-- No one can update or delete audit logs (immutable)
-- Service role can read for reporting
CREATE POLICY "Service role reads audit logs"
ON audit_logs FOR SELECT
TO service_role
USING (true);

-- ============================================
-- 7. ARCHIVE REQUESTS TABLE
-- ============================================

ALTER TABLE archive_requests ENABLE ROW LEVEL SECURITY;

-- Users can view own tenant archive requests
CREATE POLICY "Users can view tenant archive requests"
ON archive_requests FOR SELECT
TO authenticated
USING (tenant_id = get_user_tenant_id());

-- Only admins can create archive requests
CREATE POLICY "Admins can request archives"
ON archive_requests FOR INSERT
TO authenticated
WITH CHECK (
  tenant_id = get_user_tenant_id()
  AND is_admin()
);

-- Service role manages (background processing)
CREATE POLICY "Service role manages archive requests"
ON archive_requests FOR ALL
TO service_role
USING (true);

-- ============================================
-- 8. USER SETTINGS TABLE
-- ============================================

ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;

-- Users can only access their own settings
CREATE POLICY "Users manage own settings"
ON user_settings FOR ALL
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- Service role has full access
CREATE POLICY "Service role manages user settings"
ON user_settings FOR ALL
TO service_role
USING (true);

-- ============================================
-- 9. TENANT SETTINGS TABLE (SETT-01 to SETT-04)
-- ============================================

ALTER TABLE tenant_settings ENABLE ROW LEVEL SECURITY;

-- All tenant users can view tenant settings
CREATE POLICY "Users can view tenant settings"
ON tenant_settings FOR SELECT
TO authenticated
USING (tenant_id = get_user_tenant_id());

-- Only admins can modify tenant settings
CREATE POLICY "Admins manage tenant settings"
ON tenant_settings FOR ALL
TO authenticated
USING (
  tenant_id = get_user_tenant_id()
  AND is_admin()
)
WITH CHECK (
  tenant_id = get_user_tenant_id()
  AND is_admin()
);

-- Service role has full access
CREATE POLICY "Service role manages tenant settings"
ON tenant_settings FOR ALL
TO service_role
USING (true);

-- ============================================
-- 10. NOTIFICATIONS TABLE
-- ============================================

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- Users can only see their own notifications
CREATE POLICY "Users view own notifications"
ON notifications FOR SELECT
TO authenticated
USING (user_id = auth.uid());

-- Users can update their own notifications (mark as read)
CREATE POLICY "Users update own notifications"
ON notifications FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());

-- Service role creates notifications
CREATE POLICY "Service role manages notifications"
ON notifications FOR ALL
TO service_role
USING (true);

-- ============================================
-- 11. TRANSMISSION QUEUE TABLE
-- ============================================

ALTER TABLE transmission_queue ENABLE ROW LEVEL SECURITY;

-- Users can view own tenant transmission queue
CREATE POLICY "Users view tenant transmission queue"
ON transmission_queue FOR SELECT
TO authenticated
USING (tenant_id = get_user_tenant_id());

-- Service role manages (BullMQ workers)
CREATE POLICY "Service role manages transmission queue"
ON transmission_queue FOR ALL
TO service_role
USING (true);

-- ============================================
-- INDEXES FOR RLS PERFORMANCE
-- ============================================

-- Tenant isolation indexes
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_id ON invoices(tenant_id);
CREATE INDEX IF NOT EXISTS idx_users_tenant_id ON users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_signing_keys_tenant_id ON signing_keys(tenant_id);
CREATE INDEX IF NOT EXISTS idx_upload_jobs_tenant_id ON upload_jobs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_id ON audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_transmission_queue_tenant_id ON transmission_queue(tenant_id);

-- Composite indexes for common queries
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_status ON invoices(tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_bir_status ON invoices(tenant_id, bir_status);
CREATE INDEX IF NOT EXISTS idx_invoices_tenant_issue_date ON invoices(tenant_id, issue_date);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created ON audit_logs(tenant_id, created_at DESC);

-- ============================================
-- VERIFICATION QUERIES
-- ============================================

-- Check RLS is enabled on all tables
SELECT 
  schemaname,
  tablename,
  rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename IN (
    'tenants', 'users', 'invoices', 'signing_keys', 'upload_jobs',
    'audit_logs', 'archive_requests', 'user_settings', 'tenant_settings',
    'notifications', 'transmission_queue'
  );

-- Check policies exist
SELECT 
  schemaname,
  tablename,
  policyname,
  permissive,
  roles,
  cmd
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

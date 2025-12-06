-- ============================================
-- DROP EXISTING POLICIES AND RE-CREATE WITH app_metadata
-- ============================================

-- Drop old policies that use user_metadata
DROP POLICY IF EXISTS "Tenant admins can read own tenant audit logs" ON audit_logs;
DROP POLICY IF EXISTS "Tenant admins can manage tenant settings" ON tenant_settings;

-- Re-create with app_metadata (secure)
CREATE POLICY "Tenant admins can read own tenant audit logs"
ON audit_logs FOR SELECT
TO authenticated
USING (
  tenant_id = auth.uid()::text
  AND (auth.jwt() -> 'app_metadata' ->> 'role' IN ('admin', 'tenant_admin'))
);

CREATE POLICY "Tenant admins can manage tenant settings"
ON tenant_settings FOR ALL
TO authenticated
USING (
  tenant_id = auth.uid()::text
  AND (auth.jwt() -> 'app_metadata' ->> 'role' IN ('admin', 'tenant_admin'))
)
WITH CHECK (
  tenant_id = auth.uid()::text
  AND (auth.jwt() -> 'app_metadata' ->> 'role' IN ('admin', 'tenant_admin'))
);


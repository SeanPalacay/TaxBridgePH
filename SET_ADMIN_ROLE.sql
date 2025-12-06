-- ============================================
-- Set Admin Role for User (Secure Method)
-- ============================================
-- Run this in Supabase SQL Editor to grant admin access

-- Replace 'your-email@example.com' with the actual user email
UPDATE auth.users
SET raw_app_meta_data = 
  COALESCE(raw_app_meta_data, '{}'::jsonb) || 
  '{"role": "tenant_admin"}'::jsonb
WHERE email = 'jethroyacalap@gmail.com';

-- Verify the role was set
SELECT 
  id,
  email,
  raw_app_meta_data ->> 'role' as role
FROM auth.users
WHERE email = 'jethroyacalap@gmail.com';

-- ============================================
-- IMPORTANT: Use app_metadata, NOT user_metadata
-- ============================================
-- 
-- app_metadata: Only editable by service role (secure)
-- user_metadata: Editable by users (INSECURE for roles)
--
-- Always use app_metadata for:
-- - Roles (admin, tenant_admin, user)
-- - Permissions
-- - Tenant assignments
--
-- Use user_metadata for:
-- - User preferences
-- - Display settings
-- - Non-security data


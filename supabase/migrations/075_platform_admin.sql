-- ============================================================
-- 075_platform_admin.sql — platform (app-owner) super admin
--
-- Adds the cross-account layer needed to run UrbanGrowlyst as a
-- multi-tenant SaaS:
--
--   1. `platform_admins` — allow-list of auth users who can manage
--      every client workspace. No RLS policies are exposed to
--      anon/authenticated; only the service-role API routes read it.
--   2. `accounts.suspended_at` — lets the platform admin suspend a
--      client workspace. `is_account_member` now returns false while
--      the account is suspended, which blocks every RLS-backed read
--      and write for that client until reactivated.
--   3. `platform_accounts_overview()` — aggregated per-account stats
--      used by the Platform Admin dashboard (service-role only).
-- ============================================================

ALTER TABLE public.accounts
  ADD COLUMN IF NOT EXISTS suspended_at timestamptz;

CREATE TABLE IF NOT EXISTS public.platform_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.platform_admins FROM PUBLIC, anon, authenticated;

-- Block every account-scoped RLS check for suspended workspaces.
CREATE OR REPLACE FUNCTION public.is_account_member(
  target_account_id uuid,
  min_role account_role_enum DEFAULT 'viewer'::account_role_enum
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1
    FROM profiles p
    JOIN accounts a ON a.id = p.account_id
    WHERE p.user_id = auth.uid()
      AND p.account_id = target_account_id
      AND a.suspended_at IS NULL
      AND CASE p.account_role
            WHEN 'owner'  THEN 4
            WHEN 'admin'  THEN 3
            WHEN 'agent'  THEN 2
            WHEN 'viewer' THEN 1
          END
        >=
          CASE min_role
            WHEN 'owner'  THEN 4
            WHEN 'admin'  THEN 3
            WHEN 'agent'  THEN 2
            WHEN 'viewer' THEN 1
          END
  );
$function$;

ALTER FUNCTION public.is_account_member(uuid, account_role_enum) OWNER TO postgres;
GRANT EXECUTE ON FUNCTION public.is_account_member(uuid, account_role_enum)
  TO authenticated, service_role;

-- Cross-account overview for the Platform Admin dashboard.
CREATE OR REPLACE FUNCTION public.platform_accounts_overview()
RETURNS TABLE (
  id uuid,
  name text,
  created_at timestamptz,
  suspended_at timestamptz,
  default_currency text,
  owner_email text,
  owner_name text,
  members_count integer,
  contacts_count integer,
  conversations_count integer,
  messages_count integer,
  open_deals_count integer,
  open_deals_value numeric,
  ai_configured boolean,
  ai_active boolean,
  ai_auto_reply boolean,
  ai_model text,
  whatsapp_connected boolean,
  whatsapp_phone_number_id text,
  last_activity_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    a.id,
    a.name,
    a.created_at,
    a.suspended_at,
    a.default_currency,
    (
      SELECT p.email
      FROM profiles p
      WHERE p.account_id = a.id
      ORDER BY (p.account_role = 'owner') DESC, p.created_at ASC
      LIMIT 1
    ) AS owner_email,
    (
      SELECT p.full_name
      FROM profiles p
      WHERE p.account_id = a.id
      ORDER BY (p.account_role = 'owner') DESC, p.created_at ASC
      LIMIT 1
    ) AS owner_name,
    (SELECT count(*)::int FROM profiles p WHERE p.account_id = a.id) AS members_count,
    (SELECT count(*)::int FROM contacts c WHERE c.account_id = a.id) AS contacts_count,
    (SELECT count(*)::int FROM conversations c WHERE c.account_id = a.id) AS conversations_count,
    (
      SELECT count(*)::int
      FROM messages m
      JOIN conversations c ON c.id = m.conversation_id
      WHERE c.account_id = a.id
    ) AS messages_count,
    (
      SELECT count(*)::int
      FROM deals d
      WHERE d.account_id = a.id AND d.status = 'open'
    ) AS open_deals_count,
    (
      SELECT COALESCE(sum(d.value), 0)
      FROM deals d
      WHERE d.account_id = a.id AND d.status = 'open'
    ) AS open_deals_value,
    (ac.account_id IS NOT NULL) AS ai_configured,
    COALESCE(ac.is_active, false) AS ai_active,
    COALESCE(ac.auto_reply_enabled, false) AS ai_auto_reply,
    ac.model AS ai_model,
    COALESCE(wc.status = 'connected', false) AS whatsapp_connected,
    wc.phone_number_id AS whatsapp_phone_number_id,
    (SELECT max(c.updated_at) FROM conversations c WHERE c.account_id = a.id) AS last_activity_at
  FROM accounts a
  LEFT JOIN ai_configs ac ON ac.account_id = a.id
  LEFT JOIN whatsapp_config wc ON wc.account_id = a.id
  ORDER BY a.created_at DESC;
$function$;

ALTER FUNCTION public.platform_accounts_overview() OWNER TO postgres;
REVOKE ALL ON FUNCTION public.platform_accounts_overview() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_accounts_overview() TO service_role;

-- Seed the app owner as the initial platform admin.
INSERT INTO public.platform_admins (user_id)
VALUES ('816e626e-a64f-41bb-acf9-754edbad0aa6')
ON CONFLICT (user_id) DO NOTHING;

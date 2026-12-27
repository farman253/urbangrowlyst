-- ============================================================
-- 076_account_suspension_read.sql — keep suspended accounts readable
--
-- Migration 075 made `is_account_member` return false for suspended
-- workspaces, which blocks all tenant data through RLS. That is the
-- desired lockout, but it also hid the `accounts` row itself, so the
-- signed-in client could not tell *why* its workspace had gone empty.
--
-- Add a narrow membership helper that ignores suspension and use it
-- ONLY for the accounts SELECT policy. Every data table still calls
-- `is_account_member`, so suspended workspaces remain read-only /
-- inaccessible, while the app can render a clear "workspace suspended"
-- screen and API routes can reject with an explicit message.
-- ============================================================

CREATE OR REPLACE FUNCTION public.is_account_member_any_state(
  target_account_id uuid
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
    WHERE p.user_id = auth.uid()
      AND p.account_id = target_account_id
  );
$function$;

ALTER FUNCTION public.is_account_member_any_state(uuid) OWNER TO postgres;
GRANT EXECUTE ON FUNCTION public.is_account_member_any_state(uuid)
  TO authenticated, service_role;

DROP POLICY IF EXISTS accounts_select ON public.accounts;
CREATE POLICY accounts_select ON public.accounts FOR SELECT
  USING (is_account_member_any_state(id));

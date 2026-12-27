// ============================================================
// Platform (app-owner) admin helpers
//
// A platform admin is an auth user listed in `public.platform_admins`.
// That table has RLS enabled with no client policies and is revoked
// from anon/authenticated, so membership can only be checked with the
// service-role client from a server route.
//
// This layer is deliberately separate from account roles: a client
// workspace owner is still just an account member and can never reach
// platform routes unless they are explicitly allow-listed here.
// ============================================================

import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/flows/admin-client";
import { ForbiddenError, UnauthorizedError } from "./account";
import { getT } from "@/lib/i18n/translate";

const t = getT("Api");

export interface PlatformAdminContext {
  userId: string;
  email: string;
  /** Service-role client — bypasses RLS; use only for platform-admin operations. */
  admin: ReturnType<typeof supabaseAdmin>;
}

/**
 * Returns true when `userId` is in `platform_admins`.
 * Throws on a database error so callers can distinguish "not an admin"
 * from "could not verify".
 */
export async function isPlatformAdminUser(userId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin()
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("[platform-admin] allow-list lookup failed:", error);
    throw error;
  }
  return Boolean(data);
}

/**
 * Resolve the signed-in caller and require platform-admin membership.
 * Throws UnauthorizedError (401) without a session and ForbiddenError
 * (403) for normal client users.
 */
export async function requirePlatformAdmin(): Promise<PlatformAdminContext> {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new UnauthorizedError();
  }

  let allowed: boolean;
  try {
    allowed = await isPlatformAdminUser(user.id);
  } catch {
    throw new ForbiddenError(t("platform.verifyFailed"));
  }

  if (!allowed) {
    throw new ForbiddenError(t("platform.forbidden"));
  }

  return {
    userId: user.id,
    email: user.email ?? "",
    admin: supabaseAdmin(),
  };
}

// ============================================================
// PATCH /api/platform/accounts/[id]
//
// Platform-admin actions on one client workspace:
//   { action: "suspend" }  — sets accounts.suspended_at = now()
//   { action: "activate" } — clears suspended_at
//   { action: "rename", name: string } — support rename
//
// Suspension is enforced at the database layer: `is_account_member`
// (migration 075) returns false while suspended_at is set, so every
// RLS-backed read/write for that workspace is blocked. The narrow
// accounts_select policy from migration 076 keeps the row readable so
// the client can show a clear "workspace suspended" screen.
// ============================================================

import { NextResponse } from "next/server";

import { toErrorResponse } from "@/lib/auth/account";
import { requirePlatformAdmin } from "@/lib/auth/platform";
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from "@/lib/rate-limit";
import { getT } from "@/lib/i18n/translate";

const t = getT("Api");

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_NAME_LEN = 80;

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePlatformAdmin();

    const limit = checkRateLimit(
      `platform:accountAction:${ctx.userId}`,
      RATE_LIMITS.adminAction,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const { id } = await params;
    if (!UUID_RE.test(id)) {
      return NextResponse.json({ error: t("platform.invalidAccount") }, { status: 400 });
    }

    const body = (await request.json().catch(() => null)) as
      | { action?: unknown; name?: unknown }
      | null;
    const action = body?.action;

    if (action !== "suspend" && action !== "activate" && action !== "rename") {
      return NextResponse.json({ error: t("platform.invalidAction") }, { status: 400 });
    }

    // Guard against a platform admin accidentally suspending the
    // workspace they themselves belong to (locking themselves out of
    // the regular dashboard while debugging a client).
    if (action === "suspend" || action === "activate") {
      const { data: ownProfile } = await ctx.admin
        .from("profiles")
        .select("account_id")
        .eq("user_id", ctx.userId)
        .maybeSingle();
      if (ownProfile?.account_id === id && action === "suspend") {
        return NextResponse.json(
          { error: t("platform.cannotSuspendOwn") },
          { status: 400 },
        );
      }
    }

    let update: Record<string, unknown>;
    if (action === "rename") {
      const rawName = body?.name;
      if (typeof rawName !== "string") {
        return NextResponse.json(
          { error: t("platform.nameMustBeString") },
          { status: 400 },
        );
      }
      const name = rawName.trim();
      if (!name) {
        return NextResponse.json({ error: t("platform.nameEmpty") }, { status: 400 });
      }
      if (name.length > MAX_NAME_LEN) {
        return NextResponse.json(
          { error: t("platform.nameTooLong", { max: MAX_NAME_LEN }) },
          { status: 400 },
        );
      }
      update = { name };
    } else {
      update = {
        suspended_at:
          action === "suspend" ? new Date().toISOString() : null,
      };
    }

    const { data: account, error } = await ctx.admin
      .from("accounts")
      .update(update)
      .eq("id", id)
      .select("id, name, suspended_at")
      .maybeSingle();

    if (error) {
      console.error("[PATCH /api/platform/accounts/[id]] update failed:", error);
      return NextResponse.json(
        { error: t("platform.accountUpdateFailed") },
        { status: 500 },
      );
    }
    if (!account) {
      return NextResponse.json({ error: t("platform.accountNotFound") }, { status: 404 });
    }

    return NextResponse.json({ account });
  } catch (err) {
    return toErrorResponse(err);
  }
}

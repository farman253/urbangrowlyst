// ============================================================
// DELETE /api/platform/admins/[userId]
//
// Remove a user from the platform-admin allow-list. Cannot remove
// yourself — prevents a lone app owner from locking themselves out
// of the platform console.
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

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const ctx = await requirePlatformAdmin();

    const limit = checkRateLimit(
      `platform:adminRemove:${ctx.userId}`,
      RATE_LIMITS.adminAction,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const { userId } = await params;
    if (!UUID_RE.test(userId)) {
      return NextResponse.json({ error: t("platform.invalidUser") }, { status: 400 });
    }
    if (userId === ctx.userId) {
      return NextResponse.json(
        { error: t("platform.cannotRemoveSelf") },
        { status: 400 },
      );
    }

    const { error } = await ctx.admin
      .from("platform_admins")
      .delete()
      .eq("user_id", userId);

    if (error) {
      console.error("[DELETE /api/platform/admins/[userId]] delete failed:", error);
      return NextResponse.json(
        { error: t("platform.adminsSaveFailed") },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}

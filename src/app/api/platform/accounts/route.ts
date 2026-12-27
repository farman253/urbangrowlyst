// ============================================================
// GET /api/platform/accounts
//
// Cross-account list for the app-owner Platform Admin console.
// Requires platform_admins membership (see src/lib/auth/platform.ts).
// Uses the service-role RPC `platform_accounts_overview()`, which is
// revoked from anon/authenticated and granted to service_role.
// ============================================================

import { NextResponse } from "next/server";

import { toErrorResponse } from "@/lib/auth/account";
import { requirePlatformAdmin } from "@/lib/auth/platform";
import { getT } from "@/lib/i18n/translate";

const t = getT("Api");

export async function GET() {
  try {
    const ctx = await requirePlatformAdmin();

    const { data, error } = await ctx.admin.rpc("platform_accounts_overview");
    if (error) {
      console.error("[GET /api/platform/accounts] overview failed:", error);
      return NextResponse.json(
        { error: t("platform.accountsLoadFailed") },
        { status: 500 },
      );
    }

    return NextResponse.json({ accounts: data ?? [] });
  } catch (err) {
    return toErrorResponse(err);
  }
}

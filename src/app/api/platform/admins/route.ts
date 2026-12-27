// ============================================================
// /api/platform/admins
//
//   GET  — list platform admins (allow-list) with profile info.
//   POST — add an existing user to the allow-list by email.
//
// All verbs require platform-admin membership.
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

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  try {
    const ctx = await requirePlatformAdmin();

    const { data: rows, error } = await ctx.admin
      .from("platform_admins")
      .select("user_id, created_at")
      .order("created_at", { ascending: true });

    if (error) {
      console.error("[GET /api/platform/admins] list failed:", error);
      return NextResponse.json(
        { error: t("platform.adminsLoadFailed") },
        { status: 500 },
      );
    }

    const ids = (rows ?? []).map((r) => r.user_id as string);
    let profiles: Array<{
      user_id: string;
      email: string | null;
      full_name: string | null;
    }> = [];
    if (ids.length > 0) {
      const { data: profileRows, error: profileErr } = await ctx.admin
        .from("profiles")
        .select("user_id, email, full_name")
        .in("user_id", ids);
      if (profileErr) {
        console.error("[GET /api/platform/admins] profile lookup failed:", profileErr);
        return NextResponse.json(
          { error: t("platform.adminsLoadFailed") },
          { status: 500 },
        );
      }
      profiles = profileRows ?? [];
    }

    const byId = new Map(profiles.map((p) => [p.user_id, p]));
    const admins = (rows ?? []).map((row) => {
      const profile = byId.get(row.user_id as string);
      return {
        user_id: row.user_id as string,
        created_at: row.created_at as string,
        email: profile?.email ?? null,
        full_name: profile?.full_name ?? null,
      };
    });

    return NextResponse.json({ admins });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requirePlatformAdmin();

    const limit = checkRateLimit(
      `platform:adminAdd:${ctx.userId}`,
      RATE_LIMITS.adminAction,
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = (await request.json().catch(() => null)) as
      | { email?: unknown }
      | null;
    const rawEmail = body?.email;
    if (typeof rawEmail !== "string" || !EMAIL_RE.test(rawEmail.trim())) {
      return NextResponse.json(
        { error: t("platform.invalidEmail") },
        { status: 400 },
      );
    }
    const email = rawEmail.trim().toLowerCase();
    // Escape LIKE wildcards so `_` / `%` in a valid email can't broaden the match.
    const emailPattern = email.replace(/[\\%_]/g, "\\$&");

    const { data: profile, error: profileErr } = await ctx.admin
      .from("profiles")
      .select("user_id, email, full_name")
      .ilike("email", emailPattern)
      .limit(1)
      .maybeSingle();

    if (profileErr) {
      console.error("[POST /api/platform/admins] profile lookup failed:", profileErr);
      return NextResponse.json(
        { error: t("platform.adminsSaveFailed") },
        { status: 500 },
      );
    }
    if (!profile) {
      return NextResponse.json(
        { error: t("platform.adminUserNotFound") },
        { status: 404 },
      );
    }

    const { data: created, error: insertErr } = await ctx.admin
      .from("platform_admins")
      .insert({ user_id: profile.user_id })
      .select("user_id, created_at")
      .single();

    if (insertErr) {
      if (insertErr.code === "23505") {
        return NextResponse.json(
          { error: t("platform.adminAlready") },
          { status: 409 },
        );
      }
      console.error("[POST /api/platform/admins] insert failed:", insertErr);
      return NextResponse.json(
        { error: t("platform.adminsSaveFailed") },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        admin: {
          user_id: created.user_id,
          created_at: created.created_at,
          email: profile.email,
          full_name: profile.full_name,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}

// ============================================================
// GET /api/platform/me
//
// Lightweight allow-list probe used by AuthProvider to decide
// whether to show the Platform Admin nav entry. Any signed-in user
// can call it; non-platform-admins get `{ is_platform_admin: false }`
// rather than a 403 so the client never logs an error.
// ============================================================

import { NextResponse } from "next/server";

import { getSessionUser } from "@/lib/auth/session-user";
import { isPlatformAdminUser } from "@/lib/auth/platform";

export async function GET() {
  const session = await getSessionUser();
  if (!session.ok) return session.response;

  try {
    const allowed = await isPlatformAdminUser(session.user.id);
    return NextResponse.json({ is_platform_admin: allowed });
  } catch (err) {
    console.error("[GET /api/platform/me] lookup failed:", err);
    return NextResponse.json(
      { error: "Could not verify platform access." },
      { status: 500 },
    );
  }
}

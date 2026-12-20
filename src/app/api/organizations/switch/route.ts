import { NextResponse } from "next/server";
import { z } from "zod";
import { ACTIVE_ORG_COOKIE } from "@/lib/data/auth-context";
import { createClient } from "@/lib/supabase/server";

const switchSchema = z.object({
  orgId: z.string().uuid(),
});

/** Allows users belonging to multiple organizations (Accounting Firm Mode) to switch workspace. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = switchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid organization ID" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims as { sub?: string } | undefined;
  if (!claims?.sub) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const { data: membership } = await supabase
    .from("org_memberships")
    .select("org_id")
    .eq("user_id", claims.sub)
    .eq("org_id", parsed.data.orgId)
    .eq("status", "active")
    .maybeSingle();

  if (!membership) {
    return NextResponse.json({ error: "غير مصرح بالوصول لهذه المنشأة" }, { status: 403 });
  }

  const response = NextResponse.json({ ok: true, orgId: parsed.data.orgId });
  response.cookies.set(ACTIVE_ORG_COOKIE, parsed.data.orgId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}

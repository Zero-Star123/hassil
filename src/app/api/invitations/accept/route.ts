import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { ACTIVE_ORG_COOKIE } from "@/lib/data/auth-context";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";

const acceptSchema = z.object({
  token: z.string().min(16).max(200),
});

/**
 * Accepts a single-use SHA-256 hashed organization invitation for the signed-in user.
 * Enforces email match and expiration on the server using the privileged admin client.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims as { sub?: string; email?: string } | undefined;

  if (!claims?.sub || !claims.email) {
    return NextResponse.json(
      { error: "يجب تسجيل الدخول أولاً لقبول الدعوة" },
      { status: 401 },
    );
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SECRET_KEY غير مهيأ على الخادم" },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = acceptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "رمز الدعوة غير صالح" }, { status: 400 });
  }

  const tokenHash = crypto.createHash("sha256").update(parsed.data.token.trim()).digest("hex");
  const admin = createAdminClient();

  const { data: invite } = await admin
    .from("org_invitations")
    .select("id, org_id, email, role, status, expires_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!invite) {
    return NextResponse.json({ error: "رابط الدعوة غير صحيح أو غير موجود" }, { status: 404 });
  }
  if (invite.status !== "pending") {
    return NextResponse.json({ error: "تم استخدام هذه الدعوة أو إلغاؤها مسبقاً" }, { status: 409 });
  }
  if (new Date(invite.expires_at).getTime() < Date.now()) {
    return NextResponse.json({ error: "انتهت صلاحية رابط الدعوة (7 أيام)" }, { status: 410 });
  }
  if (invite.email.trim().toLowerCase() !== claims.email.trim().toLowerCase()) {
    return NextResponse.json(
      { error: `هذه الدعوة مخصصة للبريد ${invite.email} فقط` },
      { status: 403 },
    );
  }

  const { error: memberError } = await admin
    .from("org_memberships")
    .upsert(
      {
        org_id: invite.org_id,
        user_id: claims.sub,
        role: invite.role,
        status: "active",
      },
      { onConflict: "org_id,user_id" },
    );

  if (memberError) {
    return NextResponse.json({ error: memberError.message }, { status: 400 });
  }

  await admin
    .from("org_invitations")
    .update({ status: "accepted" })
    .eq("id", invite.id);

  await admin.from("audit_events").insert({
    org_id: invite.org_id,
    actor_id: claims.sub,
    actor_type: "user",
    action: "member.invitation_accepted",
    entity_type: "org_invitations",
    entity_id: invite.id,
    after_json: { email: invite.email, role: invite.role },
  });

  const response = NextResponse.json({ ok: true, orgId: invite.org_id, role: invite.role });
  response.cookies.set(ACTIVE_ORG_COOKIE, invite.org_id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return response;
}

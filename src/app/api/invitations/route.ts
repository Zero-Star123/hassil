import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { checkOrgQuota } from "@/lib/security/entitlements";

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["finance_manager", "collector", "accountant", "viewer"]),
});

/** Creates a 7-day single-use invitation storing only the SHA-256 hash of the token. */
export async function POST(request: Request) {
  const auth = await requireOrgContext("users:manage");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = inviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "البريد أو الدور غير صالح" }, { status: 400 });
  }

  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

  const { ctx } = auth;
  const quota = await checkOrgQuota(ctx, "users", 1);
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 403 });
  }

  const { data: invite, error } = await ctx.supabase
    .from("org_invitations")
    .insert({
      org_id: ctx.orgId,
      email: parsed.data.email.trim().toLowerCase(),
      role: parsed.data.role,
      token_hash: tokenHash,
      invited_by: ctx.userId,
    })
    .select("id, email, role, expires_at")
    .single();

  if (error || !invite) {
    return NextResponse.json({ error: error?.message ?? "Invitation failed" }, { status: 400 });
  }

  await logAuditEvent(ctx, {
    action: "member.invited",
    entityType: "org_invitations",
    entityId: invite.id,
    after: { email: invite.email, role: invite.role },
  });

  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin ?? "http://localhost:3001";
  return NextResponse.json(
    {
      ok: true,
      invitation: invite,
      inviteUrl: `${baseUrl}/invite?token=${rawToken}`,
    },
    { status: 201 },
  );
}

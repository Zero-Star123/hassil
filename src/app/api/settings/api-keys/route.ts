import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { checkOrgFeature } from "@/lib/security/entitlements";

const createKeySchema = z.object({
  label: z.string().min(2).max(100),
});

const revokeKeySchema = z.object({
  id: z.string().uuid(),
});

export async function GET() {
  const auth = await requireOrgContext("integrations:manage");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { ctx } = auth;
  const feature = await checkOrgFeature(ctx, "api_access");
  if (!feature.allowed) {
    return NextResponse.json({ ok: true, enabled: false, reason: feature.reason, keys: [] });
  }

  const { data: keys, error } = await ctx.supabase
    .from("org_api_keys")
    .select("id, label, key_prefix, scopes, last_used_at, revoked_at, created_at")
    .eq("org_id", ctx.orgId)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true, enabled: true, keys: keys ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireOrgContext("billing:manage");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { ctx } = auth;
  const feature = await checkOrgFeature(ctx, "api_access");
  if (!feature.allowed) {
    return NextResponse.json({ error: feature.reason }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createKeySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "اسم المفتاح غير صالح" }, { status: 400 });
  }

  const rawKey = `hsl_live_${crypto.randomBytes(24).toString("base64url")}`;
  const keyPrefix = rawKey.slice(0, 14);
  const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");

  const { data: created, error } = await ctx.supabase
    .from("org_api_keys")
    .insert({
      org_id: ctx.orgId,
      label: parsed.data.label.trim(),
      key_prefix: keyPrefix,
      key_hash: keyHash,
      created_by: ctx.userId,
    })
    .select("id, label, key_prefix, scopes, last_used_at, revoked_at, created_at")
    .single();

  if (error || !created) {
    return NextResponse.json({ error: error?.message ?? "Failed to create API key" }, { status: 400 });
  }

  await logAuditEvent(ctx, {
    action: "api_key.created",
    entityType: "org_api_keys",
    entityId: created.id,
    after: { label: created.label, key_prefix: created.key_prefix },
  });

  return NextResponse.json({ ok: true, key: created, secretKeyOnce: rawKey }, { status: 201 });
}

export async function DELETE(request: Request) {
  const auth = await requireOrgContext("billing:manage");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = revokeKeySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "معرّف المفتاح غير صالح" }, { status: 400 });
  }

  const { ctx } = auth;
  const { error } = await ctx.supabase
    .from("org_api_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .eq("org_id", ctx.orgId);

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAuditEvent(ctx, {
    action: "api_key.revoked",
    entityType: "org_api_keys",
    entityId: parsed.data.id,
  });

  return NextResponse.json({ ok: true });
}

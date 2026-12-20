import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { checkOrgQuota } from "@/lib/security/entitlements";
import { encryptConnectorSecret } from "@/lib/security/envelope-crypto";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";

const wafeqSchema = z.object({
  apiKey: z.string().min(8).max(300),
  displayName: z.string().min(2).max(120).optional(),
});

/** Connects a read-only Wafeq API key encrypted via AES-256-GCM envelope encryption. */
export async function POST(request: Request) {
  const auth = await requireOrgContext("integrations:manage");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = wafeqSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "مفتاح API غير صالح" }, { status: 400 });
  }

  const { ctx } = auth;
  const quota = await checkOrgQuota(ctx, "connections", 1);
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 403 });
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SECRET_KEY غير مهيأ على الخادم لتشفير وحفظ مفاتيح الربط" },
      { status: 503 },
    );
  }

  // Verify the API key read-only against Wafeq before storing
  const checkRes = await fetch("https://api.wafeq.com/v1/contacts/?page_size=1", {
    headers: { Authorization: `Api-Key ${parsed.data.apiKey.trim()}` },
  }).catch(() => null);

  if (!checkRes || !checkRes.ok) {
    return NextResponse.json(
      { error: "تعذر التحقق من مفتاح Wafeq API — تأكد من صحة المفتاح وصلاحية القراءة." },
      { status: 400 },
    );
  }

  const encrypted = encryptConnectorSecret({ api_key: parsed.data.apiKey.trim() });
  const admin = createAdminClient();

  const { data: conn, error: connErr } = await ctx.supabase
    .from("connections")
    .insert({
      org_id: ctx.orgId,
      connector_id: "wafeq",
      display_name: parsed.data.displayName?.trim() || "Wafeq (API Key)",
      status: "connected",
    })
    .select("id")
    .single();

  if (connErr || !conn) {
    return NextResponse.json({ error: connErr?.message ?? "Failed to create connection" }, { status: 400 });
  }

  const { error: credErr } = await admin.from("connection_credentials").upsert({
    connection_id: conn.id,
    org_id: ctx.orgId,
    encrypted_blob: encrypted.encryptedBlob,
    wrapped_dek: encrypted.wrappedDek,
    key_version: encrypted.keyVersion,
    updated_at: new Date().toISOString(),
  });

  if (credErr) {
    return NextResponse.json({ error: credErr.message }, { status: 500 });
  }

  await logAuditEvent(ctx, {
    action: "integration.wafeq_connected",
    entityType: "connections",
    entityId: conn.id,
    after: { connector_id: "wafeq", auth: "api_key_encrypted" },
  });

  return NextResponse.json({ ok: true, connectionId: conn.id }, { status: 201 });
}

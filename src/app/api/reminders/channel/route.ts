import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { checkOrgFeature } from "@/lib/security/entitlements";
import { encryptConnectorSecret } from "@/lib/security/envelope-crypto";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";

const channelSchema = z.object({
  displayPhoneLabel: z.string().min(5).max(40),
  phoneNumberId: z.string().min(5).max(60),
  wabaId: z.string().max(60).optional().nullable(),
  accessToken: z.string().min(12).max(1000),
});

export async function GET() {
  const auth = await requireOrgContext("templates:approve");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { ctx } = auth;
  const feature = await checkOrgFeature(ctx, "custom_whatsapp_number");
  if (!feature.allowed) {
    return NextResponse.json({ ok: true, enabled: false, reason: feature.reason, channel: null });
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json({ ok: true, enabled: true, channel: null });
  }

  const admin = createAdminClient();
  const { data } = await admin
    .from("org_whatsapp_channels")
    .select("display_phone_label, phone_number_id, waba_id, status, updated_at")
    .eq("org_id", ctx.orgId)
    .maybeSingle();

  return NextResponse.json({ ok: true, enabled: true, channel: data ?? null });
}

export async function POST(request: Request) {
  const auth = await requireOrgContext("billing:manage");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { ctx } = auth;
  const feature = await checkOrgFeature(ctx, "custom_whatsapp_number");
  if (!feature.allowed) {
    return NextResponse.json({ error: feature.reason }, { status: 403 });
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY غير مهيأ على الخادم" }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = channelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات رقم واتساب غير صالحة" }, { status: 400 });
  }

  const encrypted = encryptConnectorSecret({ access_token: parsed.data.accessToken.trim() });
  const admin = createAdminClient();

  const { data: saved, error } = await admin
    .from("org_whatsapp_channels")
    .upsert(
      {
        org_id: ctx.orgId,
        display_phone_label: parsed.data.displayPhoneLabel.trim(),
        phone_number_id: parsed.data.phoneNumberId.trim(),
        waba_id: parsed.data.wabaId?.trim() || null,
        status: "configured",
        encrypted_token_blob: encrypted.encryptedBlob,
        wrapped_dek: encrypted.wrappedDek,
        key_version: encrypted.keyVersion,
        updated_by: ctx.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "org_id" },
    )
    .select("display_phone_label, phone_number_id, waba_id, status, updated_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await logAuditEvent(ctx, {
    action: "whatsapp.custom_channel_configured",
    entityType: "org_whatsapp_channels",
    entityId: ctx.orgId,
    after: { display_phone_label: saved.display_phone_label, phone_number_id: saved.phone_number_id },
  });

  return NextResponse.json({ ok: true, channel: saved });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import type { Database, Json } from "@/lib/supabase/database.types";

const settingsSchema = z.object({
  nameAr: z.string().min(2).max(200).optional(),
  nameEn: z.string().max(200).nullable().optional(),
  crNumber: z.string().max(40).nullable().optional(),
  vatNumber: z.string().max(40).nullable().optional(),
  workingDays: z.array(z.number().int().min(0).max(6)).min(1).optional(),
  sendWindowStart: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  sendWindowEnd: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  defaultTone: z.enum(["friendly", "formal", "firm"]).optional(),
});

export async function PATCH(request: Request) {
  const auth = await requireOrgContext("integrations:manage");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "إعدادات غير صالحة" }, { status: 400 });
  }

  const d = parsed.data;
  const updates: Database["public"]["Tables"]["organizations"]["Update"] = {
    updated_at: new Date().toISOString(),
  };
  if (d.nameAr !== undefined) updates.name_ar = d.nameAr;
  if (d.nameEn !== undefined) updates.name_en = d.nameEn;
  if (d.crNumber !== undefined) updates.cr_number = d.crNumber;
  if (d.vatNumber !== undefined) updates.vat_number = d.vatNumber;
  if (d.workingDays !== undefined) updates.working_days = d.workingDays;
  if (d.sendWindowStart !== undefined) updates.send_window_start = d.sendWindowStart;
  if (d.sendWindowEnd !== undefined) updates.send_window_end = d.sendWindowEnd;
  if (d.defaultTone !== undefined) updates.default_tone = d.defaultTone;

  const { ctx } = auth;
  const { data: org, error } = await ctx.supabase
    .from("organizations")
    .update(updates)
    .eq("id", ctx.orgId)
    .select("*")
    .single();

  if (error || !org) {
    return NextResponse.json({ error: error?.message ?? "Failed to update settings" }, { status: 400 });
  }

  await logAuditEvent(ctx, {
    action: "organization.settings_updated",
    entityType: "organizations",
    entityId: ctx.orgId,
    after: updates as unknown as Json,
  });

  return NextResponse.json({ ok: true, org });
}

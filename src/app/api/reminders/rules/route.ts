import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";

const rulePatchSchema = z.object({
  minBalanceSar: z.number().min(0).max(1_000_000),
  cooldownHours: z.number().int().min(12).max(336),
  isActive: z.boolean(),
});

export async function PATCH(request: Request) {
  const auth = await requireOrgContext("templates:approve");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = rulePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "إعدادات قاعدة التذكير غير صالحة" }, { status: 400 });
  }

  const { ctx } = auth;
  const { data: rule, error } = await ctx.supabase
    .from("reminder_rules")
    .update({
      min_balance_sar: parsed.data.minBalanceSar,
      cooldown_hours: parsed.data.cooldownHours,
      is_active: parsed.data.isActive,
      updated_at: new Date().toISOString(),
    })
    .eq("org_id", ctx.orgId)
    .eq("is_default", true)
    .select("*")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await logAuditEvent(ctx, {
    action: "reminder_rule.updated",
    entityType: "reminder_rules",
    entityId: rule?.id ?? ctx.orgId,
    after: parsed.data,
  });

  return NextResponse.json({ ok: true, rule });
}

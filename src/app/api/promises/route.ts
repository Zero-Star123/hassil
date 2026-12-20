import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { checkOrgFeature } from "@/lib/security/entitlements";
import type { Database } from "@/lib/supabase/database.types";

const createPromiseSchema = z.object({
  customerId: z.string().uuid(),
  invoiceIds: z.array(z.string().uuid()).min(1),
  promisedAmount: z.number().positive(),
  promisedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  channel: z.enum(["phone", "whatsapp", "email", "meeting"]).optional(),
  notes: z.string().max(1000).optional(),
});

const patchPromiseSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["reschedule", "fulfill", "break", "cancel"]),
  newPromisedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(1000).optional(),
});

export async function POST(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = createPromiseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات وعد الدفع غير صالحة" }, { status: 400 });
  }

  const { ctx } = auth;
  const feature = await checkOrgFeature(ctx, "promises");
  if (!feature.allowed) {
    return NextResponse.json(
      { error: feature.reason ?? "ميزة وعود الدفع تتطلب باقة Growth فأعلى" },
      { status: 403 },
    );
  }

  const d = parsed.data;
  const { data: promise, error } = await ctx.supabase
    .from("payment_promises")
    .insert({
      org_id: ctx.orgId,
      customer_id: d.customerId,
      promised_amount: d.promisedAmount,
      promised_date: d.promisedDate,
      channel: d.channel ?? "phone",
      notes: d.notes ?? null,
      created_by: ctx.userId,
    })
    .select("*")
    .single();

  if (error || !promise) {
    return NextResponse.json({ error: error?.message ?? "Failed to create promise" }, { status: 400 });
  }

  await ctx.supabase.from("promise_invoices").insert(
    d.invoiceIds.map((invId) => ({
      promise_id: promise.id,
      invoice_id: invId,
      org_id: ctx.orgId,
    })),
  );

  await logAuditEvent(ctx, {
    action: "promise.created",
    entityType: "payment_promises",
    entityId: promise.id,
    after: { promised_amount: promise.promised_amount, promised_date: promise.promised_date },
  });

  return NextResponse.json({ ok: true, promise }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = patchPromiseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات التحديث غير صالحة" }, { status: 400 });
  }

  const { ctx } = auth;
  const d = parsed.data;
  const { data: existing } = await ctx.supabase
    .from("payment_promises")
    .select("*")
    .eq("id", d.id)
    .single();

  if (!existing) return NextResponse.json({ error: "الوعد غير موجود" }, { status: 404 });

  let updates: Database["public"]["Tables"]["payment_promises"]["Update"] = {
    updated_at: new Date().toISOString(),
  };
  if (d.action === "reschedule") {
    if (existing.reschedule_count >= existing.max_reschedules) {
      return NextResponse.json(
        { error: `تم بلوغ الحد الأقصى لإعادة الجدولة (${existing.max_reschedules})` },
        { status: 409 },
      );
    }
    if (!d.newPromisedDate) {
      return NextResponse.json({ error: "التاريخ الجديد مطلوب" }, { status: 400 });
    }
    updates = {
      ...updates,
      promised_date: d.newPromisedDate,
      reschedule_count: existing.reschedule_count + 1,
      status: "active",
      notes: d.notes ?? existing.notes,
    };
  } else if (d.action === "fulfill") {
    updates.status = "fulfilled";
    updates.evaluated_at = new Date().toISOString();
  } else if (d.action === "break") {
    updates.status = "broken";
    updates.evaluated_at = new Date().toISOString();
  } else {
    updates.status = "canceled";
  }

  const { data: updated, error } = await ctx.supabase
    .from("payment_promises")
    .update(updates)
    .eq("id", d.id)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? "Update failed" }, { status: 400 });
  }

  await logAuditEvent(ctx, {
    action: `promise.${d.action}`,
    entityType: "payment_promises",
    entityId: d.id,
    before: { status: existing.status, promised_date: existing.promised_date },
    after: { status: updated.status, promised_date: updated.promised_date },
  });

  return NextResponse.json({ ok: true, promise: updated });
}

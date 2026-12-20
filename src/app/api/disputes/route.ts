import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { checkOrgFeature } from "@/lib/security/entitlements";

const createDisputeSchema = z.object({
  invoiceId: z.string().uuid(),
  reasonCode: z.enum([
    "pricing_error",
    "quantity_mismatch",
    "service_quality",
    "not_delivered",
    "duplicate_invoice",
    "missing_po_or_approval",
    "other",
  ]),
  disputedAmount: z.number().positive(),
  pauseMode: z.enum(["disputed_part_only", "entire_invoice"]).optional(),
  targetResolutionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  description: z.string().max(2000).optional(),
});

const patchDisputeSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["open", "under_review", "resolved_accepted", "resolved_rejected", "awaiting_credit_note"]),
});

export async function POST(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = createDisputeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات النزاع غير صالحة" }, { status: 400 });
  }

  const { ctx } = auth;
  const d = parsed.data;
  const pauseMode = d.pauseMode ?? "disputed_part_only";
  if (pauseMode === "disputed_part_only") {
    const partialAllowed = await checkOrgFeature(ctx, "partial_disputes");
    if (!partialAllowed.allowed) {
      return NextResponse.json(
        { error: "ميزة النزاعات الجزئية تتطلب باقة Business فأعلى — يمكنك اختيار إيقاف كامل الفاتورة." },
        { status: 403 },
      );
    }
  }
  const { data: inv } = await ctx.supabase
    .from("invoices")
    .select("id, balance")
    .eq("id", d.invoiceId)
    .single();

  if (!inv) return NextResponse.json({ error: "الفاتورة غير موجودة" }, { status: 404 });

  if (d.disputedAmount > Number(inv.balance ?? 0)) {
    return NextResponse.json(
      { error: "المبلغ المتنازع عليه لا يمكن أن يتجاوز الرصيد المتبقي للفاتورة" },
      { status: 400 },
    );
  }

  const { data: dispute, error } = await ctx.supabase
    .from("disputes")
    .insert({
      org_id: ctx.orgId,
      invoice_id: d.invoiceId,
      reason_code: d.reasonCode,
      disputed_amount: d.disputedAmount,
      pause_mode: d.pauseMode ?? "disputed_part_only",
      target_resolution_date: d.targetResolutionDate ?? null,
      description: d.description ?? null,
      owner_id: ctx.userId,
      created_by: ctx.userId,
    })
    .select("*")
    .single();

  if (error || !dispute) {
    return NextResponse.json({ error: error?.message ?? "Failed to open dispute" }, { status: 400 });
  }

  await ctx.supabase.from("invoices").update({ dispute_flag: true }).eq("id", d.invoiceId);

  await logAuditEvent(ctx, {
    action: "dispute.opened",
    entityType: "disputes",
    entityId: dispute.id,
    after: { invoice_id: d.invoiceId, disputed_amount: d.disputedAmount, pause_mode: dispute.pause_mode },
  });

  return NextResponse.json({ ok: true, dispute }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = patchDisputeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "حالة النزاع غير صالحة" }, { status: 400 });
  }

  const { ctx } = auth;
  const resolved = parsed.data.status === "resolved_accepted" || parsed.data.status === "resolved_rejected";

  const { data: updated, error } = await ctx.supabase
    .from("disputes")
    .update({
      status: parsed.data.status,
      resolved_at: resolved ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.id)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? "Update failed" }, { status: 400 });
  }

  if (resolved) {
    const { count } = await ctx.supabase
      .from("disputes")
      .select("id", { count: "exact", head: true })
      .eq("invoice_id", updated.invoice_id)
      .in("status", ["open", "under_review", "awaiting_credit_note"]);

    if (!count || count === 0) {
      await ctx.supabase.from("invoices").update({ dispute_flag: false }).eq("id", updated.invoice_id);
    }
  }

  await logAuditEvent(ctx, {
    action: "dispute.status_updated",
    entityType: "disputes",
    entityId: updated.id,
    after: { status: updated.status },
  });

  return NextResponse.json({ ok: true, dispute: updated });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { computeInvoiceDedupeFingerprint } from "@/lib/domain/calculations";
import { checkOrgQuota } from "@/lib/security/entitlements";
import type { Database } from "@/lib/supabase/database.types";

const createInvoiceSchema = z.object({
  customerId: z.string().uuid(),
  externalNumber: z.string().min(1).max(80),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  total: z.number().positive(),
  currency: z.string().min(3).max(5).optional(),
  poNumber: z.string().max(80).optional().nullable(),
  internalNotes: z.string().max(2000).optional().nullable(),
});

const patchInvoiceSchema = z.object({
  id: z.string().uuid(),
  collectionStage: z.string().max(60).optional(),
  nextActionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  priority: z.enum(["low", "normal", "high", "critical"]).optional(),
  internalNotes: z.string().max(2000).optional(),
  voidReason: z.string().min(3).max(500).optional(),
});

export async function POST(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = createInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات الفاتورة غير صالحة", details: parsed.error.flatten() }, { status: 400 });
  }

  const d = parsed.data;
  const { ctx } = auth;

  const quota = await checkOrgQuota(ctx, "invoices_monthly", 1);
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 403 });
  }

  const { data: customer } = await ctx.supabase
    .from("customers")
    .select("id, legal_name, tax_number")
    .eq("id", d.customerId)
    .single();

  if (!customer) {
    return NextResponse.json({ error: "العميل غير موجود" }, { status: 404 });
  }

  const dedupeFingerprint = computeInvoiceDedupeFingerprint({
    customerTaxId: customer.tax_number,
    invoiceNumber: d.externalNumber,
    issueDate: d.issueDate,
    total: d.total,
  });

  const { data: duplicate } = await ctx.supabase
    .from("invoices")
    .select("id, external_number")
    .eq("org_id", ctx.orgId)
    .eq("dedupe_fingerprint", dedupeFingerprint)
    .limit(1)
    .maybeSingle();

  if (duplicate) {
    return NextResponse.json(
      { error: `ربما فاتورة مكررة: مطابقة للفاتورة ${duplicate.external_number}` },
      { status: 409 },
    );
  }

  const { data: invoice, error } = await ctx.supabase
    .from("invoices")
    .insert({
      org_id: ctx.orgId,
      customer_id: customer.id,
      external_number: d.externalNumber.trim(),
      source_type: "manual",
      dedupe_fingerprint: dedupeFingerprint,
      customer_name_snapshot: customer.legal_name,
      customer_vat_snapshot: customer.tax_number,
      issue_date: d.issueDate,
      due_date: d.dueDate,
      currency: (d.currency ?? "SAR").toUpperCase(),
      subtotal: d.total,
      total: d.total,
      paid_amount: 0,
      credited_amount: 0,
      status: "open",
      po_number: d.poNumber?.trim() || null,
      internal_notes: d.internalNotes?.trim() || null,
      created_by: ctx.userId,
    })
    .select("*")
    .single();

  if (error || !invoice) {
    return NextResponse.json({ error: error?.message ?? "Failed to create invoice" }, { status: 400 });
  }

  await logAuditEvent(ctx, {
    action: "invoice.created_manual",
    entityType: "invoices",
    entityId: invoice.id,
    after: { external_number: invoice.external_number, total: invoice.total },
  });

  return NextResponse.json({ ok: true, invoice }, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = patchInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات التحديث غير صالحة" }, { status: 400 });
  }

  const d = parsed.data;
  const { ctx } = auth;

  const { data: existing } = await ctx.supabase
    .from("invoices")
    .select("id, source_type, status, internal_notes, collection_stage")
    .eq("id", d.id)
    .single();

  if (!existing) {
    return NextResponse.json({ error: "الفاتورة غير موجودة" }, { status: 404 });
  }

  // Strictly enforce Read-only principle: only manual invoices can be manually voided.
  const updates: Database["public"]["Tables"]["invoices"]["Update"] = {
    updated_at: new Date().toISOString(),
  };
  if (d.collectionStage !== undefined) updates.collection_stage = d.collectionStage;
  if (d.nextActionDate !== undefined) updates.next_action_date = d.nextActionDate;
  if (d.priority !== undefined) updates.priority = d.priority;
  if (d.internalNotes !== undefined) updates.internal_notes = d.internalNotes;

  if (d.voidReason) {
    if (existing.source_type !== "manual") {
      return NextResponse.json(
        { error: "الفواتير المستوردة من موصل للقراءة فقط ولا يمكن إلغاؤها يدوياً داخل حصّل" },
        { status: 403 },
      );
    }
    updates.status = "void";
    updates.void_reason = d.voidReason;
  }

  const { data: updated, error } = await ctx.supabase
    .from("invoices")
    .update(updates)
    .eq("id", d.id)
    .select("*")
    .single();

  if (error || !updated) {
    return NextResponse.json({ error: error?.message ?? "Update failed" }, { status: 400 });
  }

  await logAuditEvent(ctx, {
    action: d.voidReason ? "invoice.voided_manual" : "invoice.followup_updated",
    entityType: "invoices",
    entityId: updated.id,
    before: { internal_notes: existing.internal_notes, status: existing.status },
    after: { internal_notes: updated.internal_notes, status: updated.status },
  });

  return NextResponse.json({ ok: true, invoice: updated });
}

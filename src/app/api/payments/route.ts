import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { toHalalas, fromHalalas } from "@/lib/domain/calculations";

const recordPaymentSchema = z.object({
  customerId: z.string().uuid(),
  amount: z.number().positive(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  method: z.enum(["bank_transfer", "mada", "card", "cash", "cheque", "gateway_link", "other"]).optional(),
  referenceNo: z.string().max(100).optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  allocations: z
    .array(
      z.object({
        invoiceId: z.string().uuid(),
        allocatedAmount: z.number().positive(),
      }),
    )
    .optional(),
});

/** Records an Unmatched follow-up payment (immediately pauses reminders) + allocations. */
export async function POST(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = recordPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات الدفعة غير صالحة" }, { status: 400 });
  }

  const d = parsed.data;
  const { ctx } = auth;
  const allocations = d.allocations ?? [];
  const totalAllocHalalas = allocations.reduce((s, a) => s + toHalalas(a.allocatedAmount), 0);
  const paymentHalalas = toHalalas(d.amount);

  if (totalAllocHalalas > paymentHalalas) {
    return NextResponse.json(
      { error: "مجموع التخصيصات لا يمكن أن يتجاوز مبلغ الدفعة" },
      { status: 400 },
    );
  }

  const unallocatedAmount = fromHalalas(paymentHalalas - totalAllocHalalas);

  const { data: payment, error: payErr } = await ctx.supabase
    .from("payments")
    .insert({
      org_id: ctx.orgId,
      customer_id: d.customerId,
      amount: d.amount,
      unallocated_amount: unallocatedAmount,
      payment_date: d.paymentDate,
      method: d.method ?? "bank_transfer",
      reference_no: d.referenceNo?.trim() || null,
      match_status: "unmatched",
      notes: d.notes?.trim() || null,
      created_by: ctx.userId,
    })
    .select("*")
    .single();

  if (payErr || !payment) {
    return NextResponse.json({ error: payErr?.message ?? "Failed to record payment" }, { status: 400 });
  }

  for (const alloc of allocations) {
    await ctx.supabase.from("payment_allocations").insert({
      org_id: ctx.orgId,
      payment_id: payment.id,
      invoice_id: alloc.invoiceId,
      allocated_amount: alloc.allocatedAmount,
    });

    const { data: inv } = await ctx.supabase
      .from("invoices")
      .select("total, paid_amount, credited_amount")
      .eq("id", alloc.invoiceId)
      .single();

    if (inv) {
      const nextPaid = fromHalalas(toHalalas(Number(inv.paid_amount)) + toHalalas(alloc.allocatedAmount));
      const remaining = toHalalas(Number(inv.total)) - toHalalas(nextPaid) - toHalalas(Number(inv.credited_amount));
      const nextStatus = remaining <= 0 ? "paid" : nextPaid > 0 ? "partially_paid" : "open";
      await ctx.supabase
        .from("invoices")
        .update({
          paid_amount: nextPaid,
          status: nextStatus,
          paid_at: remaining <= 0 ? new Date().toISOString() : null,
        })
        .eq("id", alloc.invoiceId);
    }
  }

  await logAuditEvent(ctx, {
    action: "payment.recorded_unmatched",
    entityType: "payments",
    entityId: payment.id,
    after: { amount: payment.amount, unallocated_amount: unallocatedAmount, match_status: "unmatched" },
  });

  return NextResponse.json({ ok: true, payment }, { status: 201 });
}

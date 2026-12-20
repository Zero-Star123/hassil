import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { fromHalalas, toHalalas } from "@/lib/domain/calculations";

const reverseSchema = z.object({
  paymentId: z.string().uuid(),
  reason: z.string().min(3).max(500),
});

/** Creates an immutable negative reversal entry and restores allocated invoice balances. */
export async function POST(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = reverseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "سبب العكس إلزامي (3 أحرف على الأقل)" }, { status: 400 });
  }

  const { ctx } = auth;
  const { data: original } = await ctx.supabase
    .from("payments")
    .select("*")
    .eq("id", parsed.data.paymentId)
    .single();

  if (!original || Number(original.amount) <= 0) {
    return NextResponse.json({ error: "الدفعة غير موجودة أو سبق عكسها" }, { status: 404 });
  }

  const { data: existingRev } = await ctx.supabase
    .from("payments")
    .select("id")
    .eq("reversed_payment_id", original.id)
    .limit(1)
    .maybeSingle();

  if (existingRev) {
    return NextResponse.json({ error: "تم عكس هذه الدفعة مسبقاً" }, { status: 409 });
  }

  const { data: reversal, error } = await ctx.supabase
    .from("payments")
    .insert({
      org_id: ctx.orgId,
      customer_id: original.customer_id,
      amount: -Math.abs(Number(original.amount)),
      unallocated_amount: 0,
      payment_date: new Date().toISOString().slice(0, 10),
      method: original.method,
      reference_no: original.reference_no ? `REV-${original.reference_no}` : null,
      match_status: "matched",
      reversed_payment_id: original.id,
      reversal_reason: parsed.data.reason.trim(),
      created_by: ctx.userId,
    })
    .select("*")
    .single();

  if (error || !reversal) {
    return NextResponse.json({ error: error?.message ?? "Reversal failed" }, { status: 400 });
  }

  // Restore allocated invoice paid_amount & status safely
  const { data: allocs } = await ctx.supabase
    .from("payment_allocations")
    .select("invoice_id, allocated_amount")
    .eq("payment_id", original.id);

  for (const alloc of allocs ?? []) {
    const { data: inv } = await ctx.supabase
      .from("invoices")
      .select("total, paid_amount, credited_amount")
      .eq("id", alloc.invoice_id)
      .single();
    if (!inv) continue;

    const nextPaid = fromHalalas(
      Math.max(toHalalas(Number(inv.paid_amount)) - toHalalas(Number(alloc.allocated_amount)), 0),
    );
    const remaining = toHalalas(Number(inv.total)) - toHalalas(nextPaid) - toHalalas(Number(inv.credited_amount));
    const nextStatus = remaining <= 0 ? "paid" : nextPaid > 0 ? "partially_paid" : "open";
    await ctx.supabase
      .from("invoices")
      .update({
        paid_amount: nextPaid,
        status: nextStatus,
        paid_at: remaining <= 0 ? new Date().toISOString() : null,
      })
      .eq("id", alloc.invoice_id);
  }

  await logAuditEvent(ctx, {
    action: "payment.reversed",
    entityType: "payments",
    entityId: reversal.id,
    after: { reversed_payment_id: original.id, reason: parsed.data.reason.trim(), amount: reversal.amount },
  });

  return NextResponse.json({ ok: true, reversal }, { status: 201 });
}

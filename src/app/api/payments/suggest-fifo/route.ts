import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOrgContext } from "@/lib/data/auth-context";
import { computeInvoiceBalance, suggestFifoAllocations } from "@/lib/domain/calculations";

const fifoSchema = z.object({
  customerId: z.string().uuid(),
  paymentAmount: z.number().positive(),
});

export async function POST(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = fifoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment parameters" }, { status: 400 });
  }

  const { data: rows } = await auth.ctx.supabase
    .from("invoices")
    .select("id, external_number, due_date, total, paid_amount, credited_amount")
    .eq("org_id", auth.ctx.orgId)
    .eq("customer_id", parsed.data.customerId)
    .in("status", ["open", "partially_paid"])
    .is("deleted_at", null)
    .order("due_date", { ascending: true });

  const openInvoices = (rows ?? [])
    .map((r) => ({
      id: r.id,
      externalNumber: r.external_number,
      dueDate: r.due_date,
      balance: computeInvoiceBalance(Number(r.total), Number(r.paid_amount), Number(r.credited_amount)),
    }))
    .filter((i) => i.balance > 0);

  const suggestion = suggestFifoAllocations(parsed.data.paymentAmount, openInvoices);
  return NextResponse.json({
    allocations: suggestion.allocations.map((a) => ({
      ...a,
      invoiceNumber: openInvoices.find((o) => o.id === a.invoiceId)?.externalNumber ?? a.invoiceId,
    })),
    unallocatedAmount: suggestion.unallocatedAmount,
  });
}

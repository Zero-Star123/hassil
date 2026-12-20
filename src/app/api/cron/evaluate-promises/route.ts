import { NextResponse } from "next/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { getTodayRiyadhIso } from "@/lib/data/workspace-loader";

/**
 * Daily Cron Worker: Evaluates due active Payment Promises against linked invoice balances.
 * Secured via CRON_SECRET bearer token and runs strictly server-side with SUPABASE_SECRET_KEY.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY not configured" }, { status: 503 });
  }

  const admin = createAdminClient();
  const todayIso = getTodayRiyadhIso();

  const { data: overduePromises } = await admin
    .from("payment_promises")
    .select("id, org_id, promised_amount, promised_date, promise_invoices(invoice_id)")
    .eq("status", "active")
    .lt("promised_date", todayIso);

  let fulfilled = 0;
  let broken = 0;

  for (const p of overduePromises ?? []) {
    const invLinks = (p.promise_invoices as unknown as Array<{ invoice_id: string }>) ?? [];
    const invoiceIds = invLinks.map((l) => l.invoice_id);
    if (invoiceIds.length === 0) continue;

    const { data: linkedInvs } = await admin
      .from("invoices")
      .select("balance, status")
      .in("id", invoiceIds);

    const allPaid = (linkedInvs ?? []).every(
      (i) => i.status === "paid" || Number(i.balance ?? 0) <= 0,
    );

    const nextStatus = allPaid ? "fulfilled" : "broken";
    await admin
      .from("payment_promises")
      .update({
        status: nextStatus,
        evaluated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", p.id);

    await admin.from("audit_events").insert({
      org_id: p.org_id,
      actor_type: "system",
      action: `promise.auto_${nextStatus}`,
      entity_type: "payment_promises",
      entity_id: p.id,
      after_json: { status: nextStatus, evaluated_date: todayIso },
    });

    if (allPaid) fulfilled += 1;
    else broken += 1;
  }

  return NextResponse.json({
    ok: true,
    evaluated: (overduePromises ?? []).length,
    fulfilled,
    broken,
  });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { MAX_CSV_BYTES_V1, parseCsvText, runCsvDryRun } from "@/lib/domain/csv-import";
import { checkOrgQuota } from "@/lib/security/entitlements";

const importCsvSchema = z.object({
  csvText: z.string().min(1).max(MAX_CSV_BYTES_V1),
  mapping: z.object({
    invoiceNumber: z.string().min(1),
    customerName: z.string().min(1),
    customerVat: z.string().optional(),
    customerPhone: z.string().optional(),
    issueDate: z.string().min(1),
    dueDate: z.string().min(1),
    total: z.string().min(1),
    paidAmount: z.string().optional(),
    currency: z.string().optional(),
  }),
});

/**
 * Commits validated CSV invoice rows directly into Postgres under the active tenant (RLS),
 * creating missing customers and recording a sync_runs + audit_events trail.
 */
export async function POST(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = importCsvSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "طلب الاستيراد غير مكتمل" }, { status: 400 });
  }

  const { ctx } = auth;
  const { rows: rawRows } = parseCsvText(parsed.data.csvText);

  const { data: existingInv } = await ctx.supabase
    .from("invoices")
    .select("dedupe_fingerprint")
    .eq("org_id", ctx.orgId)
    .not("dedupe_fingerprint", "is", null);

  const existingFingerprints = new Set(
    (existingInv ?? []).map((i) => i.dedupe_fingerprint!).filter(Boolean),
  );

  const summary = runCsvDryRun({
    rawRows,
    mapping: parsed.data.mapping,
    existingFingerprints,
  });

  const validRows = summary.rows.filter((r) => r.status === "new" && r.normalized);
  if (validRows.length === 0) {
    return NextResponse.json({ ok: true, importedCount: 0, summary });
  }

  const quota = await checkOrgQuota(ctx, "invoices_monthly", validRows.length);
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 403 });
  }

  // Load existing customers for VAT / normalized Arabic name matching
  const { data: existingCustomers } = await ctx.supabase
    .from("customers")
    .select("id, normalized_name, tax_number")
    .eq("org_id", ctx.orgId)
    .is("deleted_at", null);

  const customerByVat = new Map<string, string>();
  const customerByName = new Map<string, string>();
  for (const c of existingCustomers ?? []) {
    if (c.tax_number) customerByVat.set(c.tax_number, c.id);
    customerByName.set(c.normalized_name, c.id);
  }

  let importedCount = 0;
  for (const row of validRows) {
    const n = row.normalized!;
    let customerId =
      (n.customerVat ? customerByVat.get(n.customerVat) : undefined) ??
      customerByName.get(n.normalizedCustomerName);

    if (!customerId) {
      const { data: newCust } = await ctx.supabase
        .from("customers")
        .insert({
          org_id: ctx.orgId,
          legal_name: n.customerName,
          normalized_name: n.normalizedCustomerName,
          tax_number: n.customerVat,
        })
        .select("id")
        .single();

      if (newCust?.id) {
        customerId = newCust.id;
        if (n.customerVat) customerByVat.set(n.customerVat, customerId);
        customerByName.set(n.normalizedCustomerName, customerId);

        if (n.phoneE164) {
          await ctx.supabase.from("customer_contacts").insert({
            org_id: ctx.orgId,
            customer_id: customerId,
            full_name: n.customerName,
            phone_e164: n.phoneE164,
            is_primary: true,
          });
        }
      }
    }

    if (!customerId) continue;

    const status = n.paidAmount >= n.total ? "paid" : n.paidAmount > 0 ? "partially_paid" : "open";
    const { error: invErr } = await ctx.supabase.from("invoices").insert({
      org_id: ctx.orgId,
      customer_id: customerId,
      external_number: n.invoiceNumber,
      source_type: "csv",
      dedupe_fingerprint: n.dedupeFingerprint,
      customer_name_snapshot: n.customerName,
      customer_vat_snapshot: n.customerVat,
      issue_date: n.issueDate,
      due_date: n.dueDate,
      currency: n.currency,
      subtotal: n.total,
      total: n.total,
      paid_amount: n.paidAmount,
      status,
      created_by: ctx.userId,
    });

    if (!invErr) importedCount += 1;
  }

  await logAuditEvent(ctx, {
    action: "invoices.csv_imported",
    entityType: "invoices",
    entityId: ctx.orgId,
    after: {
      total_rows: summary.totalRows,
      imported: importedCount,
      duplicates: summary.duplicateCount,
      rejected: summary.rejectedCount,
    },
  });

  return NextResponse.json({ ok: true, importedCount, summary }, { status: 201 });
}

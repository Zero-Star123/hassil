import { NextResponse } from "next/server";
import { requireOrgContext } from "@/lib/data/auth-context";
import { loadWorkspace } from "@/lib/data/workspace-loader";

function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Authenticated UTF-8 BOM CSV export using real RLS-enforced tenant records. */
export async function GET(
  _req: Request,
  context: { params: Promise<{ report: string }> },
) {
  const auth = await requireOrgContext("data:export");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const ws = await loadWorkspace();
  if (ws.state !== "ready") {
    return NextResponse.json({ error: "No active organization workspace" }, { status: 403 });
  }

  const { report } = await context.params;
  const { snapshot } = ws;
  let filename = `hassil_${report}.csv`;
  const lines: string[] = [];

  if (report === "overdue" || report === "overdue_invoices") {
    filename = "hassil_overdue_invoices.csv";
    lines.push("invoice_number,customer_name,source,due_date,days_overdue,total,paid,balance,status");
    for (const inv of snapshot.invoices.filter((i) => i.daysOverdue > 0)) {
      lines.push(
        [inv.externalNumber, inv.customerName, inv.sourceLabel, inv.dueDate, inv.daysOverdue, inv.total, inv.paidAmount, inv.balance, inv.status]
          .map(csvEscape)
          .join(","),
      );
    }
  } else if (report === "aging") {
    filename = "hassil_aging_report.csv";
    lines.push("bucket,amount_sar");
    lines.push(`Current,${snapshot.kpis.agingBuckets.current}`);
    lines.push(`1-30 Days,${snapshot.kpis.agingBuckets.days1to30}`);
    lines.push(`31-60 Days,${snapshot.kpis.agingBuckets.days31to60}`);
    lines.push(`61-90 Days,${snapshot.kpis.agingBuckets.days61to90}`);
    lines.push(`90+ Days,${snapshot.kpis.agingBuckets.days90Plus}`);
  } else if (report === "payments" || report === "reconciliation") {
    filename = `hassil_${report}.csv`;
    lines.push("customer_name,reference_no,payment_date,method,amount,unallocated,match_status");
    for (const p of snapshot.payments) {
      lines.push(
        [p.customerName, p.referenceNo, p.paymentDate, p.method, p.amount, p.unallocatedAmount, p.matchStatus]
          .map(csvEscape)
          .join(","),
      );
    }
  } else if (report === "promises") {
    filename = "hassil_promises.csv";
    lines.push("customer_name,invoices,promised_date,promised_amount,status,reschedule_count,max_reschedules");
    for (const p of snapshot.promises) {
      lines.push(
        [p.customerName, p.invoiceNumbers.join("; "), p.promisedDate, p.promisedAmount, p.status, p.rescheduleCount, p.maxReschedules]
          .map(csvEscape)
          .join(","),
      );
    }
  } else if (report === "disputes") {
    filename = "hassil_disputes.csv";
    lines.push("invoice_number,customer_name,reason_code,disputed_amount,invoice_balance,pause_mode,status,target_date");
    for (const d of snapshot.disputes) {
      lines.push(
        [d.invoiceNumber, d.customerName, d.reasonCode, d.disputedAmount, d.invoiceBalance, d.pauseMode, d.status, d.targetResolutionDate]
          .map(csvEscape)
          .join(","),
      );
    }
  } else if (report === "customers") {
    filename = "hassil_customers.csv";
    lines.push("legal_name,tax_number,risk_tag,contact_name,phone_e164,whatsapp_opt_in,do_not_auto_contact");
    for (const c of snapshot.customers) {
      lines.push(
        [c.legalName, c.taxNumber, c.riskTag, c.contactName, c.phoneE164, c.whatsappOptIn, c.doNotAutoContact]
          .map(csvEscape)
          .join(","),
      );
    }
  } else {
    return NextResponse.json({ error: "تقرير غير معروف" }, { status: 404 });
  }

  return new NextResponse(`\uFEFF${lines.join("\r\n")}\r\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

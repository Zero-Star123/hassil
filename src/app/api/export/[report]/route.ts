import { NextResponse } from "next/server";
import { requireOrgContext } from "@/lib/data/auth-context";
import { loadWorkspace } from "@/lib/data/workspace-loader";
import { diffDays } from "@/lib/domain/calculations";

function csvEscape(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Authenticated UTF-8 BOM CSV export covering all 13 HASSIL reports on real RLS-enforced tenant records. */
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
  } else if (report === "monthly_collection") {
    filename = "hassil_monthly_collection.csv";
    lines.push("month,invoiced_sar,collected_sar,collection_rate_pct,dso_days_snapshot,cei_pct_snapshot");
    const months = new Map<string, { invoiced: number; collected: number }>();
    for (const inv of snapshot.invoices) {
      const ym = inv.issueDate.slice(0, 7);
      const cur = months.get(ym) ?? { invoiced: 0, collected: 0 };
      cur.invoiced += inv.total;
      months.set(ym, cur);
    }
    for (const pay of snapshot.payments) {
      const ym = pay.paymentDate.slice(0, 7);
      const cur = months.get(ym) ?? { invoiced: 0, collected: 0 };
      cur.collected += pay.amount;
      months.set(ym, cur);
    }
    for (const [ym, v] of [...months.entries()].sort()) {
      const rate = v.invoiced > 0 ? Math.round((v.collected / v.invoiced) * 1000) / 10 : 0;
      lines.push(
        [ym, v.invoiced.toFixed(2), v.collected.toFixed(2), rate, snapshot.kpis.dsoDays, snapshot.kpis.ceiPercentage ?? ""]
          .map(csvEscape)
          .join(","),
      );
    }
  } else if (report === "collector_performance") {
    filename = "hassil_collector_performance.csv";
    lines.push("assignee,open_invoices,open_balance_sar,overdue_balance_sar,collected_invoices");
    const stats = new Map<string, { open: number; openBal: number; overdueBal: number; paid: number }>();
    for (const inv of snapshot.invoices) {
      const key = inv.assignedToName || "غير مسند";
      const cur = stats.get(key) ?? { open: 0, openBal: 0, overdueBal: 0, paid: 0 };
      if (inv.status === "paid") {
        cur.paid += 1;
      } else if (inv.status === "open" || inv.status === "partially_paid") {
        cur.open += 1;
        cur.openBal += inv.balance;
        if (inv.daysOverdue > 0) cur.overdueBal += inv.balance;
      }
      stats.set(key, cur);
    }
    for (const [name, s] of stats.entries()) {
      lines.push([name, s.open, s.openBal.toFixed(2), s.overdueBal.toFixed(2), s.paid].map(csvEscape).join(","));
    }
  } else if (report === "cashflow_forecast") {
    filename = "hassil_cashflow_forecast.csv";
    lines.push("window,base_expected_sar,conservative_expected_sar,active_promises_sar");
    const activePromisesSum = snapshot.promises
      .filter((p) => p.status === "active")
      .reduce((acc, p) => acc + p.promisedAmount, 0);
    for (const days of [7, 30, 60, 90]) {
      const dueInWindow = snapshot.invoices
        .filter((i) => (i.status === "open" || i.status === "partially_paid") && i.balance > 0)
        .filter((i) => {
          const remaining = diffDays(i.dueDate, snapshot.todayIso);
          return remaining <= days;
        })
        .reduce((acc, i) => acc + i.balance, 0);
      const promiseInWindow = snapshot.promises
        .filter((p) => p.status === "active")
        .filter((p) => diffDays(p.promisedDate, snapshot.todayIso) <= days)
        .reduce((acc, p) => acc + p.promisedAmount, 0);
      const base = Math.round((dueInWindow * 0.65 + promiseInWindow * 0.85) * 100) / 100;
      const conservative = Math.round((dueInWindow * 0.4 + promiseInWindow * 0.6) * 100) / 100;
      lines.push(
        [`Next ${days} days`, base.toFixed(2), conservative.toFixed(2), activePromisesSum.toFixed(2)]
          .map(csvEscape)
          .join(","),
      );
    }
  } else if (report === "reminder_effectiveness") {
    filename = "hassil_reminder_effectiveness.csv";
    lines.push("channel,status,count,dry_run_count");
    const agg = new Map<string, { total: number; dryRun: number }>();
    for (const job of snapshot.recentReminderJobs) {
      const k = `${job.channel}|${job.status}`;
      const cur = agg.get(k) ?? { total: 0, dryRun: 0 };
      cur.total += 1;
      if (job.isDryRun) cur.dryRun += 1;
      agg.set(k, cur);
    }
    for (const [k, v] of agg.entries()) {
      const [channel, status] = k.split("|");
      lines.push([channel, status, v.total, v.dryRun].map(csvEscape).join(","));
    }
  } else if (report === "concentration") {
    filename = "hassil_receivables_concentration.csv";
    lines.push("customer_name,open_balance_sar,share_of_total_pct,overdue_balance_sar");
    const totals = new Map<string, { name: string; open: number; overdue: number }>();
    for (const inv of snapshot.invoices) {
      if (inv.status !== "open" && inv.status !== "partially_paid") continue;
      const cur = totals.get(inv.customerId) ?? { name: inv.customerName, open: 0, overdue: 0 };
      cur.open += inv.balance;
      if (inv.daysOverdue > 0) cur.overdue += inv.balance;
      totals.set(inv.customerId, cur);
    }
    const grand = Math.max(snapshot.kpis.totalReceivables, 1);
    const top5 = [...totals.values()].sort((a, b) => b.open - a.open).slice(0, 5);
    for (const row of top5) {
      const share = Math.round((row.open / grand) * 1000) / 10;
      lines.push([row.name, row.open.toFixed(2), share, row.overdue.toFixed(2)].map(csvEscape).join(","));
    }
  } else if (report === "payment_behavior") {
    filename = "hassil_payment_behavior.csv";
    lines.push("customer_name,total_invoices,paid_invoices,avg_days_to_pay,max_days_overdue");
    const byCust = new Map<string, { name: string; total: number; paid: number; sumDays: number; maxOverdue: number }>();
    for (const inv of snapshot.invoices) {
      const cur = byCust.get(inv.customerId) ?? {
        name: inv.customerName,
        total: 0,
        paid: 0,
        sumDays: 0,
        maxOverdue: 0,
      };
      cur.total += 1;
      if (inv.status === "paid" && inv.paidAt) {
        cur.paid += 1;
        cur.sumDays += Math.max(diffDays(inv.paidAt.slice(0, 10), inv.issueDate), 0);
      }
      if (inv.daysOverdue > cur.maxOverdue) cur.maxOverdue = inv.daysOverdue;
      byCust.set(inv.customerId, cur);
    }
    for (const row of byCust.values()) {
      const avg = row.paid > 0 ? Math.round((row.sumDays / row.paid) * 10) / 10 : "";
      lines.push([row.name, row.total, row.paid, avg, row.maxOverdue].map(csvEscape).join(","));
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

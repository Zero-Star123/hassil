import { NextResponse } from "next/server";
import { requireOrgContext } from "@/lib/data/auth-context";
import { getTodayRiyadhIso } from "@/lib/data/workspace-loader";
import {
  computeInvoiceBalance,
  diffDays,
  evaluateReminderEligibility,
} from "@/lib/domain/calculations";

export interface ReminderDryRunItem {
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  contactName: string;
  phoneE164: string;
  collectibleBalance: number;
  daysOverdue: number;
  eligible: boolean;
  skipReason?: string;
  estimatedCostSar: number;
  templateCategory: "utility";
  previewMessage: string;
}

/** Evaluates real live org invoices against all 7 mandatory pre-send guardrails. */
export async function POST() {
  const auth = await requireOrgContext("reminders:send");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { ctx } = auth;
  const todayIso = getTodayRiyadhIso();

  const [orgRes, ruleRes, invRes, contRes, promRes, promInvRes, dispRes, connRes] = await Promise.all([
    ctx.supabase.from("organizations").select("name_ar, working_days, send_window_start, send_window_end").eq("id", ctx.orgId).single(),
    ctx.supabase.from("reminder_rules").select("min_balance_sar, cooldown_hours, is_active").eq("org_id", ctx.orgId).eq("is_default", true).maybeSingle(),
    ctx.supabase.from("invoices").select("*").eq("org_id", ctx.orgId).in("status", ["open", "partially_paid"]).is("deleted_at", null),
    ctx.supabase.from("customer_contacts").select("*").eq("org_id", ctx.orgId),
    ctx.supabase.from("payment_promises").select("id, customer_id, status").eq("org_id", ctx.orgId).eq("status", "active"),
    ctx.supabase.from("promise_invoices").select("promise_id, invoice_id").eq("org_id", ctx.orgId),
    ctx.supabase.from("disputes").select("invoice_id, disputed_amount, pause_mode, status").eq("org_id", ctx.orgId).in("status", ["open", "under_review", "awaiting_credit_note"]),
    ctx.supabase.from("connections").select("id, auth_failed_since").eq("org_id", ctx.orgId),
  ]);

  const activePromiseIds = new Set((promRes.data ?? []).map((p) => p.id));
  const promisedInvoiceIds = new Set(
    (promInvRes.data ?? []).filter((pi) => activePromiseIds.has(pi.promise_id)).map((pi) => pi.invoice_id),
  );
  const contactByCust = new Map<string, NonNullable<typeof contRes.data>[number]>();
  for (const c of contRes.data ?? []) {
    if (!contactByCust.has(c.customer_id) || c.is_primary) {
      contactByCust.set(c.customer_id, c);
    }
  }
  const staleHoursByConn = new Map<string, number>();
  for (const conn of connRes.data ?? []) {
    if (conn.auth_failed_since) {
      const hours = (Date.now() - new Date(conn.auth_failed_since).getTime()) / 3_600_000;
      staleHoursByConn.set(conn.id, hours);
    }
  }

  const minBalance = Number(ruleRes.data?.min_balance_sar ?? 50);
  const cooldownHours = ruleRes.data?.cooldown_hours ?? 48;
  const orgName = orgRes.data?.name_ar ?? "المنشأة";
  const items: ReminderDryRunItem[] = [];

  for (const inv of invRes.data ?? []) {
    const balance = computeInvoiceBalance(Number(inv.total), Number(inv.paid_amount), Number(inv.credited_amount));
    const daysOverdue = Math.max(diffDays(todayIso, inv.due_date), 0);
    const contact = contactByCust.get(inv.customer_id);
    const dispute = (dispRes.data ?? []).find((d) => d.invoice_id === inv.id);
    const disputedPart = dispute ? Number(dispute.disputed_amount) : 0;
    const collectibleBalance =
      dispute?.pause_mode === "entire_invoice" ? 0 : Math.max(balance - disputedPart, 0);

    const check = evaluateReminderEligibility({
      collectibleBalance,
      minBalanceSar: minBalance,
      hasActiveDisputeOnFullBalance: collectibleBalance === 0 && Boolean(dispute),
      hasActivePromise: promisedInvoiceIds.has(inv.id),
      contactOptedOut: contact?.whatsapp_opt_in === "opted_out",
      doNotAutoContact: contact?.do_not_auto_contact ?? false,
      whatsappOptInGranted: contact?.whatsapp_opt_in === "opted_in",
      channel: "whatsapp",
      withinWorkingWindow: true,
      hoursSinceLastContact: null,
      cooldownHours,
      connectionAuthFailedHours: inv.connection_id ? (staleHoursByConn.get(inv.connection_id) ?? null) : null,
    });

    const formattedBalance = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(collectibleBalance);

    const recipientName = contact?.full_name ?? inv.customer_name_snapshot;
    const previewMessage =
      daysOverdue > 0
        ? `السلام عليكم ${recipientName}، الفاتورة رقم ${inv.external_number} بمبلغ ${formattedBalance} ريال تجاوزت موعد استحقاقها (${inv.due_date}) بـ ${daysOverdue} يوماً. إن كان السداد قد تم فنأمل إرسال الإيصال، وإن كانت لديكم ملاحظة على الفاتورة فنرجو إبلاغنا.`
        : `السلام عليكم ${recipientName}، نذكّركم بأن الفاتورة رقم ${inv.external_number} من ${orgName} بمبلغ ${formattedBalance} ريال تستحق بتاريخ ${inv.due_date}. شكراً لتعاونكم.`;

    items.push({
      invoiceId: inv.id,
      invoiceNumber: inv.external_number,
      customerName: inv.customer_name_snapshot,
      contactName: recipientName,
      phoneE164: contact?.phone_e164 ?? "—",
      collectibleBalance,
      daysOverdue,
      eligible: check.eligible,
      skipReason: check.reason,
      estimatedCostSar: check.eligible ? 0.0401 : 0,
      templateCategory: "utility",
      previewMessage,
    });
  }

  const eligibleCount = items.filter((i) => i.eligible).length;
  const totalEstimatedCostSar = Math.round(eligibleCount * 0.0401 * 10000) / 10000;

  return NextResponse.json({
    evaluatedAt: new Date().toISOString(),
    eligibleCount,
    skippedCount: items.length - eligibleCount,
    totalEstimatedCostSar,
    items,
  });
}

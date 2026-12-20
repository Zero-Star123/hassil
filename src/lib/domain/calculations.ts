import crypto from "node:crypto";

/** Converts a SAR decimal amount to integer halalas to prevent float precision drift. */
export function toHalalas(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

/** Converts integer halalas back to SAR rounded to 2 decimal places. */
export function fromHalalas(halalas: number): number {
  return Math.round(halalas) / 100;
}

/** Computes invoice remaining balance: max(total - paid - credited, 0). */
export function computeInvoiceBalance(total: number, paidAmount: number, creditedAmount: number): number {
  const bal = toHalalas(total) - toHalalas(paidAmount) - toHalalas(creditedAmount);
  return fromHalalas(Math.max(bal, 0));
}

/** Formats money consistently with Western digits and tabular alignment support. */
export function formatSar(amount: number, locale: "ar" | "en" = "ar"): string {
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return locale === "ar" ? `${formatted} ر.س` : `SAR ${formatted}`;
}

/**
 * Normalizes Arabic and English customer names for duplicate detection:
 * strips diacritics, normalizes alef/yaa/taa marbouta, and collapses whitespace.
 */
export function normalizeArabicName(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "") // remove Arabic harakat
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalizes Saudi mobile/landline strings into E.164 (+9665XXXXXXXX) when valid. */
export function normalizeSaudiPhoneE164(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  if (/^\+9665\d{8}$/.test(digits)) return digits;
  if (/^9665\d{8}$/.test(digits)) return `+${digits}`;
  if (/^05\d{8}$/.test(digits)) return `+966${digits.slice(1)}`;
  if (/^5\d{8}$/.test(digits)) return `+966${digits}`;
  if (/^\+\d{8,15}$/.test(digits)) return digits;
  return null;
}

/** Computes a deterministic SHA-256 secondary fingerprint to catch cross-source duplicate invoices. */
export function computeInvoiceDedupeFingerprint(params: {
  customerTaxId?: string | null;
  invoiceNumber: string;
  issueDate: string;
  total: number;
}): string {
  const vat = (params.customerTaxId ?? "").trim().replace(/\s+/g, "");
  const invNo = params.invoiceNumber.trim().toUpperCase().replace(/\s+/g, "");
  const date = params.issueDate.slice(0, 10);
  const totalHalalas = toHalalas(params.total);
  return crypto
    .createHash("sha256")
    .update(`${vat}|${invNo}|${date}|${totalHalalas}`)
    .digest("hex");
}

export interface InvoiceRecordForKpi {
  id: string;
  customerId: string;
  status: "open" | "partially_paid" | "paid" | "void" | "written_off";
  issueDate: string;
  dueDate: string;
  paidAt?: string | null;
  total: number;
  paidAmount: number;
  creditedAmount: number;
  disputeFlag?: boolean;
  disputedAmount?: number;
}

export interface PromiseRecordForKpi {
  status: "active" | "fulfilled" | "partially_fulfilled" | "broken" | "rescheduled" | "canceled";
  promisedDate: string;
  promisedAmount: number;
}

export interface DashboardKpis {
  totalReceivables: number;
  overdueAmount: number;
  overdueCount: number;
  overduePercentage: number;
  dueSoon7DaysAmount: number;
  dueSoon7DaysCount: number;
  weightedAvgDaysOverdue: number;
  expectedCollection30Days: number;
  dsoDays: number;
  ceiPercentage: number | null;
  avgActualDaysToPay: number | null;
  agingBuckets: {
    current: number;
    days1to30: number;
    days31to60: number;
    days61to90: number;
    days90Plus: number;
  };
}

/** Calculates days between two YYYY-MM-DD dates in Riyadh calendar terms. */
export function diffDays(laterIsoDate: string, earlierIsoDate: string): number {
  const a = new Date(`${laterIsoDate.slice(0, 10)}T00:00:00Z`).getTime();
  const b = new Date(`${earlierIsoDate.slice(0, 10)}T00:00:00Z`).getTime();
  return Math.round((a - b) / 86_400_000);
}

/** Computes all server-side dashboard KPIs matching Section 4.3 formulas. */
export function computeDashboardKpis(params: {
  invoices: InvoiceRecordForKpi[];
  promises: PromiseRecordForKpi[];
  todayIso: string; // YYYY-MM-DD in Asia/Riyadh
  periodDays?: number;
  historicalOnTimeRate?: number; // 0..1 fallback 0.60 when sparse data
}): DashboardKpis {
  const periodDays = params.periodDays ?? 90;
  const fallbackRate = params.historicalOnTimeRate ?? 0.6;

  let totalHalalas = 0;
  let overdueHalalas = 0;
  let overdueCount = 0;
  let dueSoonHalalas = 0;
  let dueSoonCount = 0;
  let weightedDaysNumerator = 0;

  let currentHalalas = 0;
  let d1to30Halalas = 0;
  let d31to60Halalas = 0;
  let d61to90Halalas = 0;
  let d90PlusHalalas = 0;

  let creditSalesInPeriodHalalas = 0;
  let paidDaysSum = 0;
  let paidCount = 0;

  const activeInvoices = params.invoices.filter(
    (inv) => inv.status !== "void" && inv.status !== "written_off",
  );

  for (const inv of activeInvoices) {
    const ageFromIssue = diffDays(params.todayIso, inv.issueDate);
    if (ageFromIssue >= 0 && ageFromIssue <= periodDays) {
      creditSalesInPeriodHalalas += toHalalas(inv.total);
    }

    if (inv.status === "paid" && inv.paidAt) {
      const daysToPay = Math.max(diffDays(inv.paidAt, inv.issueDate), 0);
      paidDaysSum += daysToPay;
      paidCount += 1;
    }

    if (inv.status !== "open" && inv.status !== "partially_paid") {
      continue;
    }

    const balHalalas = Math.max(
      toHalalas(inv.total) - toHalalas(inv.paidAmount) - toHalalas(inv.creditedAmount),
      0,
    );
    if (balHalalas === 0) continue;

    totalHalalas += balHalalas;
    const daysOverdue = diffDays(params.todayIso, inv.dueDate);

    if (daysOverdue <= 0) {
      currentHalalas += balHalalas;
      const daysUntilDue = -daysOverdue;
      if (daysUntilDue >= 0 && daysUntilDue <= 7) {
        dueSoonHalalas += balHalalas;
        dueSoonCount += 1;
      }
    } else {
      overdueHalalas += balHalalas;
      overdueCount += 1;
      weightedDaysNumerator += daysOverdue * balHalalas;

      if (daysOverdue <= 30) d1to30Halalas += balHalalas;
      else if (daysOverdue <= 60) d31to60Halalas += balHalalas;
      else if (daysOverdue <= 90) d61to90Halalas += balHalalas;
      else d90PlusHalalas += balHalalas;
    }
  }

  // Expected collection (30 days): active promises in 30d + invoices due in 0..30d * historical rate
  let expectedHalalas = 0;
  for (const p of params.promises) {
    if (p.status !== "active") continue;
    const d = diffDays(p.promisedDate, params.todayIso);
    if (d >= 0 && d <= 30) {
      expectedHalalas += toHalalas(p.promisedAmount);
    }
  }
  for (const inv of activeInvoices) {
    if (inv.status !== "open" && inv.status !== "partially_paid") continue;
    const d = diffDays(inv.dueDate, params.todayIso);
    if (d >= 0 && d <= 30) {
      const balHalalas = Math.max(
        toHalalas(inv.total) - toHalalas(inv.paidAmount) - toHalalas(inv.creditedAmount),
        0,
      );
      expectedHalalas += Math.round(balHalalas * fallbackRate);
    }
  }

  const overduePercentage =
    totalHalalas > 0 ? Math.round((overdueHalalas / totalHalalas) * 1000) / 10 : 0;
  const weightedAvgDaysOverdue =
    overdueHalalas > 0 ? Math.round((weightedDaysNumerator / overdueHalalas) * 10) / 10 : 0;
  const dsoDays =
    creditSalesInPeriodHalalas > 0
      ? Math.round((totalHalalas / creditSalesInPeriodHalalas) * periodDays * 10) / 10
      : 0;

  // Simplified CEI approximation using current vs total receivables when opening balance = 0 baseline
  const ceiDenominator = creditSalesInPeriodHalalas - currentHalalas;
  const ceiPercentage =
    creditSalesInPeriodHalalas > 0 && ceiDenominator > 0
      ? Math.min(
          100,
          Math.max(0, Math.round(((creditSalesInPeriodHalalas - totalHalalas) / ceiDenominator) * 1000) / 10),
        )
      : null;

  return {
    totalReceivables: fromHalalas(totalHalalas),
    overdueAmount: fromHalalas(overdueHalalas),
    overdueCount,
    overduePercentage,
    dueSoon7DaysAmount: fromHalalas(dueSoonHalalas),
    dueSoon7DaysCount: dueSoonCount,
    weightedAvgDaysOverdue,
    expectedCollection30Days: fromHalalas(expectedHalalas),
    dsoDays,
    ceiPercentage,
    avgActualDaysToPay: paidCount > 0 ? Math.round((paidDaysSum / paidCount) * 10) / 10 : null,
    agingBuckets: {
      current: fromHalalas(currentHalalas),
      days1to30: fromHalalas(d1to30Halalas),
      days31to60: fromHalalas(d31to60Halalas),
      days61to90: fromHalalas(d61to90Halalas),
      days90Plus: fromHalalas(d90PlusHalalas),
    },
  };
}

export interface OpenInvoiceCandidate {
  id: string;
  dueDate: string;
  balance: number;
}

/** Suggests FIFO (oldest due date first) payment allocation across multiple invoices. */
export function suggestFifoAllocations(
  paymentAmount: number,
  openInvoices: OpenInvoiceCandidate[],
): { allocations: Array<{ invoiceId: string; allocatedAmount: number }>; unallocatedAmount: number } {
  const sorted = [...openInvoices]
    .filter((i) => i.balance > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  let remainingHalalas = toHalalas(paymentAmount);
  const allocations: Array<{ invoiceId: string; allocatedAmount: number }> = [];

  for (const inv of sorted) {
    if (remainingHalalas <= 0) break;
    const invBalHalalas = toHalalas(inv.balance);
    const alloc = Math.min(remainingHalalas, invBalHalalas);
    if (alloc > 0) {
      allocations.push({
        invoiceId: inv.id,
        allocatedAmount: fromHalalas(alloc),
      });
      remainingHalalas -= alloc;
    }
  }

  return {
    allocations,
    unallocatedAmount: fromHalalas(Math.max(remainingHalalas, 0)),
  };
}

export interface ReminderEligibilityInput {
  collectibleBalance: number;
  minBalanceSar: number;
  hasActiveDisputeOnFullBalance: boolean;
  hasActivePromise: boolean;
  contactOptedOut: boolean;
  doNotAutoContact: boolean;
  whatsappOptInGranted: boolean;
  channel: "whatsapp" | "email" | "phone_task";
  withinWorkingWindow: boolean;
  hoursSinceLastContact: number | null;
  cooldownHours: number;
  connectionAuthFailedHours: number | null;
}

/** Evaluates all mandatory pre-send guardrails right before dispatching any reminder. */
export function evaluateReminderEligibility(
  input: ReminderEligibilityInput,
): { eligible: boolean; reason?: string } {
  if (input.connectionAuthFailedHours !== null && input.connectionAuthFailedHours >= 48) {
    return { eligible: false, reason: "stale_sync_over_48h" };
  }
  if (input.collectibleBalance <= input.minBalanceSar) {
    return { eligible: false, reason: "below_min_balance" };
  }
  if (input.hasActiveDisputeOnFullBalance) {
    return { eligible: false, reason: "active_dispute" };
  }
  if (input.hasActivePromise) {
    return { eligible: false, reason: "active_promise" };
  }
  if (input.contactOptedOut || input.doNotAutoContact) {
    return { eligible: false, reason: "contact_opted_out" };
  }
  if (input.channel === "whatsapp" && !input.whatsappOptInGranted) {
    return { eligible: false, reason: "missing_whatsapp_opt_in" };
  }
  if (!input.withinWorkingWindow) {
    return { eligible: false, reason: "outside_working_window" };
  }
  if (input.hoursSinceLastContact !== null && input.hoursSinceLastContact < input.cooldownHours) {
    return { eligible: false, reason: "cooldown_active" };
  }
  return { eligible: true };
}

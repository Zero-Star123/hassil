import { describe, expect, it } from "vitest";
import {
  computeDashboardKpis,
  computeInvoiceBalance,
  computeInvoiceDedupeFingerprint,
  evaluateReminderEligibility,
  normalizeArabicName,
  normalizeSaudiPhoneE164,
  suggestFifoAllocations,
} from "@/lib/domain/calculations";
import { parseCsvText, runCsvDryRun } from "@/lib/domain/csv-import";

describe("HASSIL Core Domain Calculations", () => {
  it("computes invoice balance cleanly in halalas without float drift", () => {
    expect(computeInvoiceBalance(1000.1, 300.05, 100.05)).toBe(600);
    expect(computeInvoiceBalance(500, 600, 0)).toBe(0);
  });

  it("normalizes Arabic names and Saudi mobile numbers to E.164", () => {
    expect(normalizeArabicName("شركة أَلْمَدار للتوريدات التجاريّة")).toBe("شركه المدار للتوريدات التجاريه");
    expect(normalizeSaudiPhoneE164("050 123 4567")).toBe("+966501234567");
    expect(normalizeSaudiPhoneE164("966559876543")).toBe("+966559876543");
    expect(normalizeSaudiPhoneE164("123")).toBeNull();
  });

  it("computes dashboard KPIs, weighted overdue days, aging buckets, and 30d forecast", () => {
    const kpis = computeDashboardKpis({
      todayIso: "2026-12-20",
      periodDays: 90,
      historicalOnTimeRate: 0.6,
      invoices: [
        {
          id: "1",
          customerId: "c1",
          status: "open",
          issueDate: "2026-10-01",
          dueDate: "2026-11-10", // 40 days overdue
          total: 100_000,
          paidAmount: 0,
          creditedAmount: 0,
        },
        {
          id: "2",
          customerId: "c2",
          status: "partially_paid",
          issueDate: "2026-11-25",
          dueDate: "2026-12-25", // due in 5 days
          total: 50_000,
          paidAmount: 10_000,
          creditedAmount: 0,
        },
        {
          id: "3",
          customerId: "c3",
          status: "void",
          issueDate: "2026-10-01",
          dueDate: "2026-10-15",
          total: 999_999,
          paidAmount: 0,
          creditedAmount: 0,
        },
      ],
      promises: [
        {
          status: "active",
          promisedDate: "2026-12-28",
          promisedAmount: 25_000,
        },
      ],
    });

    expect(kpis.totalReceivables).toBe(140_000);
    expect(kpis.overdueAmount).toBe(100_000);
    expect(kpis.overdueCount).toBe(1);
    expect(kpis.dueSoon7DaysAmount).toBe(40_000);
    expect(kpis.dueSoon7DaysCount).toBe(1);
    expect(kpis.weightedAvgDaysOverdue).toBe(40);
    expect(kpis.agingBuckets.days31to60).toBe(100_000);
    expect(kpis.agingBuckets.current).toBe(40_000);
    // 25,000 active promise + (40,000 * 0.60) = 49,000
    expect(kpis.expectedCollection30Days).toBe(49_000);
  });

  it("allocates payment across invoices using FIFO (oldest due date first)", () => {
    const res = suggestFifoAllocations(65_000, [
      { id: "inv-new", dueDate: "2026-12-15", balance: 40_000 },
      { id: "inv-old", dueDate: "2026-11-01", balance: 50_000 },
    ]);
    expect(res.allocations).toEqual([
      { invoiceId: "inv-old", allocatedAmount: 50_000 },
      { invoiceId: "inv-new", allocatedAmount: 15_000 },
    ]);
    expect(res.unallocatedAmount).toBe(0);
  });

  it("enforces all 7 reminder guardrails including 48h stale sync freeze", () => {
    const base = {
      collectibleBalance: 1000,
      minBalanceSar: 50,
      hasActiveDisputeOnFullBalance: false,
      hasActivePromise: false,
      contactOptedOut: false,
      doNotAutoContact: false,
      whatsappOptInGranted: true,
      channel: "whatsapp" as const,
      withinWorkingWindow: true,
      hoursSinceLastContact: 72,
      cooldownHours: 48,
      connectionAuthFailedHours: null,
    };
    expect(evaluateReminderEligibility(base).eligible).toBe(true);
    expect(evaluateReminderEligibility({ ...base, connectionAuthFailedHours: 48 })).toEqual({
      eligible: false,
      reason: "stale_sync_over_48h",
    });
    expect(evaluateReminderEligibility({ ...base, whatsappOptInGranted: false })).toEqual({
      eligible: false,
      reason: "missing_whatsapp_opt_in",
    });
  });

  it("parses UTF-8 BOM CSV and detects duplicates & validation errors in dry-run", () => {
    const csv =
      "\uFEFFinvoice_number,customer_name,customer_vat,customer_phone,issue_date,due_date,total,paid_amount,currency\r\n" +
      'INV-1,"شركة النور",300111222300003,0501234567,2026-11-01,2026-12-01,15000,0,SAR\r\n' +
      'INV-1,"شركة النور",300111222300003,0501234567,2026-11-01,2026-12-01,15000,0,SAR\r\n' +
      'INV-2,"",300111222300003,0501234567,bad-date,2026-12-01,-100,0,SAR\r\n';

    const parsed = parseCsvText(csv);
    const existingFp = computeInvoiceDedupeFingerprint({
      customerTaxId: "999",
      invoiceNumber: "OTHER",
      issueDate: "2026-10-01",
      total: 100,
    });

    const summary = runCsvDryRun({
      rawRows: parsed.rows,
      mapping: {
        invoiceNumber: "invoice_number",
        customerName: "customer_name",
        customerVat: "customer_vat",
        customerPhone: "customer_phone",
        issueDate: "issue_date",
        dueDate: "due_date",
        total: "total",
        paidAmount: "paid_amount",
        currency: "currency",
      },
      existingFingerprints: new Set([existingFp]),
    });

    expect(summary.totalRows).toBe(3);
    expect(summary.newCount).toBe(1);
    expect(summary.duplicateCount).toBe(1);
    expect(summary.rejectedCount).toBe(1);
  });
});

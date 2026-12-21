"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileSpreadsheet, Lock, Plus, Search, Upload, X } from "lucide-react";
import { formatSar } from "@/lib/domain/calculations";
import { getDictionary, type Locale } from "@/lib/i18n/dictionaries";
import type { CustomerViewModel, InvoiceViewModel } from "@/lib/data/types";
import type { CsvDryRunSummary } from "@/lib/domain/csv-import";
import { StatusBadge } from "./StatusBadge";

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function InvoicesView({
  locale,
  initialInvoices,
  customers,
  todayIso,
}: {
  locale: Locale;
  initialInvoices: InvoiceViewModel[];
  customers: CustomerViewModel[];
  todayIso: string;
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const [invoices, setInvoices] = useState<InvoiceViewModel[]>(initialInvoices);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [agingFilter, setAgingFilter] = useState<string>("all");
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceViewModel | null>(null);
  const [followUpNotes, setFollowUpNotes] = useState("");
  const [voidReason, setVoidReason] = useState("");
  const [drawerMsg, setDrawerMsg] = useState<string | null>(null);
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCustomerId, setNewCustomerId] = useState(customers[0]?.id ?? "");
  const [newInvNumber, setNewInvNumber] = useState("");
  const [newIssueDate, setNewIssueDate] = useState(todayIso);
  const [newDueDate, setNewDueDate] = useState(addDaysIso(todayIso, 30));
  const [newTotal, setNewTotal] = useState("");
  const [newPoNumber, setNewPoNumber] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const [csvText, setCsvText] = useState(
    "invoice_number,customer_name,customer_vat,customer_phone,issue_date,due_date,total,paid_amount,currency\n",
  );
  const [dryRunResult, setDryRunResult] = useState<CsvDryRunSummary | null>(null);
  const [dryRunError, setDryRunError] = useState<string | null>(null);
  const [runningDryRun, setRunningDryRun] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter === "overdue" && inv.daysOverdue <= 0) return false;
      if (statusFilter === "disputed" && !inv.disputeFlag) return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "overdue" &&
        statusFilter !== "disputed" &&
        inv.status !== statusFilter
      ) {
        return false;
      }
      if (agingFilter === "current" && inv.daysOverdue > 0) return false;
      if (agingFilter === "1-30" && (inv.daysOverdue < 1 || inv.daysOverdue > 30)) return false;
      if (agingFilter === "31-60" && (inv.daysOverdue < 31 || inv.daysOverdue > 60)) return false;
      if (agingFilter === "61-90" && (inv.daysOverdue < 61 || inv.daysOverdue > 90)) return false;
      if (agingFilter === "90+" && inv.daysOverdue <= 90) return false;
      if (!q) return true;
      return (
        inv.externalNumber.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        (inv.poNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [invoices, query, statusFilter, agingFilter]);

  async function handleAddManualInvoice(e: React.FormEvent) {
    e.preventDefault();
    setModalError(null);
    const totalNum = Number(newTotal);
    const cust = customers.find((c) => c.id === newCustomerId);
    if (!cust || !Number.isFinite(totalNum) || totalNum <= 0) {
      setModalError(
        locale === "ar"
          ? "يرجى اختيار العميل وإدخال مبلغ صحيح."
          : "Please select a customer and enter a valid amount.",
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: newCustomerId,
          externalNumber: newInvNumber.trim(),
          issueDate: newIssueDate,
          dueDate: newDueDate,
          total: totalNum,
          poNumber: newPoNumber.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setModalError(data.error ?? (locale === "ar" ? "تعذر حفظ الفاتورة" : "Failed to save invoice"));
        return;
      }

      setInvoices((prev) => [
        {
          id: data.invoice.id,
          externalNumber: newInvNumber.trim(),
          customerId: newCustomerId,
          customerName: cust.legalName,
          sourceType: "manual",
          sourceLabel: "Manual",
          status: "open",
          issueDate: newIssueDate,
          dueDate: newDueDate,
          paidAt: null,
          total: totalNum,
          paidAmount: 0,
          creditedAmount: 0,
          disputeFlag: false,
          disputedAmount: 0,
          assignedToName: "—",
          collectionStage: "new",
          priority: "normal",
          nextActionDate: null,
          poNumber: newPoNumber.trim() || null,
          internalNotes: "",
          balance: totalNum,
          daysOverdue: 0,
        },
        ...prev,
      ]);

      setShowAddModal(false);
      setNewInvNumber("");
      setNewTotal("");
      setNewPoNumber("");
      router.refresh();
    } catch {
      setModalError(locale === "ar" ? "تعذر الاتصال بالخادم" : "Network error");
    } finally {
      setSaving(false);
    }
  }

  async function voidSelectedManualInvoice() {
    if (!selectedInvoice || selectedInvoice.sourceType !== "manual" || voidReason.trim().length < 3) {
      return;
    }
    setDrawerMsg(null);
    const res = await fetch("/api/invoices", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: selectedInvoice.id, voidReason: voidReason.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setDrawerMsg(data.error ?? (locale === "ar" ? "تعذر إلغاء الفاتورة" : "Failed to void invoice"));
      return;
    }
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === selectedInvoice.id ? { ...inv, status: "void", balance: 0, daysOverdue: 0 } : inv,
      ),
    );
    setSelectedInvoice((prev) =>
      prev ? { ...prev, status: "void", balance: 0, daysOverdue: 0 } : null,
    );
    setVoidReason("");
    setDrawerMsg(locale === "ar" ? "تم إلغاء الفاتورة اليدوية بنجاح." : "Manual invoice voided.");
    router.refresh();
  }

  function openDrawer(inv: InvoiceViewModel) {
    setSelectedInvoice(inv);
    setFollowUpNotes(inv.internalNotes);
    setDrawerMsg(null);
  }

  async function saveFollowUpMetadata() {
    if (!selectedInvoice) return;
    setDrawerMsg(null);
    const res = await fetch("/api/invoices", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: selectedInvoice.id,
        internalNotes: followUpNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setDrawerMsg(data.error ?? (locale === "ar" ? "تعذر حفظ الملاحظات" : "Failed to save notes"));
      return;
    }
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === selectedInvoice.id ? { ...inv, internalNotes: followUpNotes } : inv,
      ),
    );
    setSelectedInvoice((prev) => (prev ? { ...prev, internalNotes: followUpNotes } : null));
    setDrawerMsg(locale === "ar" ? "تم حفظ ملاحظات المتابعة." : "Follow-up notes saved.");
  }

  async function commitCsvToDatabase() {
    setRunningDryRun(true);
    setDryRunError(null);
    try {
      const res = await fetch("/api/invoices/import-csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csvText,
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDryRunError(data.error ?? (locale === "ar" ? "فشل الاستيراد" : "Import failed"));
      } else {
        setDryRunResult(data.summary);
        window.location.reload();
      }
    } catch {
      setDryRunError(locale === "ar" ? "تعذر الاتصال بالخادم" : "Network error");
    } finally {
      setRunningDryRun(false);
    }
  }

  async function handleCsvFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setDryRunResult(null);
    setDryRunError(null);

    if (file.name.toLowerCase().endsWith(".xlsx")) {
      try {
        const { readSheet } = await import("read-excel-file/browser");
        const rows = await readSheet(file);
        const toCsvCell = (val: unknown) => {
          if (val === null || val === undefined) return "";
          const str =
            val instanceof Date
              ? val.toISOString().slice(0, 10)
              : String(val).trim();
          return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
        };
        const converted = rows
          .filter((r) => r.some((cell) => cell !== null && cell !== undefined && String(cell).trim() !== ""))
          .map((r) => r.map(toCsvCell).join(","))
          .join("\n");
        setCsvText(converted);
      } catch {
        setDryRunError(
          locale === "ar"
            ? "تعذر قراءة ملف Excel (.xlsx). تأكد أن الملف غير محمي بكلمة مرور ويطابق أعمدة القالب."
            : "Could not read .xlsx file. Ensure it is not password-protected and matches template headers.",
        );
      }
      return;
    }

    const text = await file.text();
    setCsvText(text);
  }

  async function runCsvPreview() {
    setRunningDryRun(true);
    setDryRunError(null);
    try {
      const res = await fetch("/api/invoices/csv-dry-run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          csvText,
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDryRunError(data.error ?? (locale === "ar" ? "تعذر تشغيل الفحص" : "Dry-run failed"));
      } else {
        setDryRunResult(data.summary);
      }
    } catch {
      setDryRunError(locale === "ar" ? "تعذر الاتصال بالخادم" : "Network error");
    } finally {
      setRunningDryRun(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{dict.nav.invoices}</h1>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-teal-800" />
            <span>{dict.common.readOnlyNotice}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/invoices/csv-dry-run"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{locale === "ar" ? "قالب CSV رسمي (UTF-8 BOM)" : "Official CSV Template"}</span>
          </a>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-medium text-teal-900 hover:bg-teal-100 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{dict.common.addInvoice}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowCsvPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f3d3e] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{dict.common.importCsv}</span>
          </button>
        </div>
      </div>

      {/* CSV Dry-Run Importer Panel */}
      {showCsvPanel && (
        <div className="rounded-xl border border-teal-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-teal-800" />
              <h2 className="font-bold text-sm text-slate-900">
                {locale === "ar"
                  ? "استيراد الفواتير وفحص التكرار قبل الحفظ (CSV Dry-Run)"
                  : "CSV Importer & Duplicate Guard (Dry-Run)"}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowCsvPanel(false)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-1.5 cursor-pointer hover:bg-slate-50">
              <span>{locale === "ar" ? "رفع ملف Excel (.xlsx) أو CSV..." : "Upload Excel (.xlsx) or CSV..."}</span>
              <input
                type="file"
                accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={handleCsvFileChange}
                className="hidden"
              />
            </label>
            <span className="text-slate-500">
              {locale === "ar"
                ? "الحد الأقصى للإصدار الأول: 10MB / 20,000 صف · يتحقق من البصمة المكررة وتنسيق التواريخ"
                : "V1 Limit: 10MB / 20,000 rows · Checks duplicate fingerprints & date formats"}
            </span>
          </div>

          <textarea
            dir="ltr"
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="invoice_number,customer_name,customer_vat,customer_phone,issue_date,due_date,total,paid_amount,currency"
            className="w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={runCsvPreview}
              disabled={runningDryRun}
              className="rounded-lg bg-[#0f3d3e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
            >
              {runningDryRun
                ? locale === "ar"
                  ? "جاري التحقق..."
                  : "Validating..."
                : locale === "ar"
                  ? "تشغيل الفحص التجريبي (Dry-Run)"
                  : "Run Server Dry-Run Validation"}
            </button>

            {dryRunResult && dryRunResult.newCount > 0 && (
              <button
                type="button"
                onClick={commitCsvToDatabase}
                disabled={runningDryRun}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {locale === "ar"
                  ? `اعتماد وحفظ ${dryRunResult.newCount} فاتورة`
                  : `Commit ${dryRunResult.newCount} New Invoices`}
              </button>
            )}
          </div>

          {dryRunError && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {dryRunError}
            </div>
          )}

          {dryRunResult && (
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div className="flex flex-wrap gap-3 text-xs">
                <StatusBadge
                  label={`${locale === "ar" ? "جديدة صالحة" : "New Valid"}: ${dryRunResult.newCount}`}
                  variant="success"
                />
                <StatusBadge
                  label={`${locale === "ar" ? "مكررة محجوبة" : "Duplicates"}: ${dryRunResult.duplicateCount}`}
                  variant="warning"
                />
                <StatusBadge
                  label={`${locale === "ar" ? "مرفوضة بأخطاء" : "Rejected"}: ${dryRunResult.rejectedCount}`}
                  variant="danger"
                />
              </div>

              <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                {dryRunResult.rows.map((r) => (
                  <div
                    key={r.rowNumber}
                    className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2 bg-slate-50"
                  >
                    <span className="font-medium text-slate-700 tabular-nums">
                      {locale === "ar" ? `صف #${r.rowNumber}` : `Row #${r.rowNumber}`}
                      {r.normalized ? ` · ${r.normalized.invoiceNumber} (${r.normalized.customerName})` : ""}
                    </span>
                    <span className="text-slate-600">
                      {r.errors.length > 0
                        ? r.errors.join(" | ")
                        : formatSar(r.normalized?.total ?? 0, locale)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="relative flex-1 min-w-60">
          <Search className="w-4 h-4 text-slate-400 absolute top-2.5 start-3" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.common.searchPlaceholder}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 ps-9 pe-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700"
        >
          <option value="all">{locale === "ar" ? "كل الحالات" : "All Statuses"}</option>
          <option value="overdue">{locale === "ar" ? "المتأخرة فقط" : "Overdue Only"}</option>
          <option value="open">{dict.statuses.open}</option>
          <option value="partially_paid">{dict.statuses.partially_paid}</option>
          <option value="disputed">{dict.statuses.disputed}</option>
          <option value="paid">{dict.statuses.paid}</option>
          <option value="void">{dict.statuses.void}</option>
        </select>

        <select
          value={agingFilter}
          onChange={(e) => setAgingFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700"
        >
          <option value="all">{locale === "ar" ? "كل فئات التأخر" : "All Aging Buckets"}</option>
          <option value="current">{locale === "ar" ? "جارية (غير متأخرة)" : "Current"}</option>
          <option value="1-30">1 – 30</option>
          <option value="31-60">31 – 60</option>
          <option value="61-90">61 – 90</option>
          <option value="90+">90+</option>
        </select>
      </div>

      {/* Financial Table or Empty State */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
        {filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              {locale === "ar" ? "لا توجد فواتير مطابقة حالياً" : "No matching invoices found"}
            </p>
            <p className="text-xs text-slate-500">
              {locale === "ar"
                ? "استورد ملف CSV أو أضف أول فاتورة يدوياً بعد إضافة عميل."
                : "Import a CSV file or add your first invoice manually after creating a customer."}
            </p>
          </div>
        ) : (
          <table className="w-full text-sm text-start">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "رقم الفاتورة" : "Invoice #"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "العميل" : "Customer"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "المصدر" : "Source"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "الاستحقاق" : "Due Date"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "الإجمالي" : "Total"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "المتبقي" : "Balance"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "الحالة" : "Status"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((inv) => (
                <tr
                  key={inv.id}
                  onClick={() => openDrawer(inv)}
                  className="hover:bg-teal-50/40 cursor-pointer transition-colors"
                >
                  <td className="px-4 py-3 font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                    {inv.externalNumber}
                  </td>
                  <td className="px-4 py-3 text-slate-800">{inv.customerName}</td>
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{inv.sourceLabel}</td>
                  <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                    <div className="text-slate-700">{inv.dueDate}</div>
                    {inv.daysOverdue > 0 && (
                      <div className="text-xs text-rose-600">
                        {locale === "ar" ? `متأخرة ${inv.daysOverdue} يوم` : `${inv.daysOverdue}d overdue`}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                    {formatSar(inv.total, locale)}
                  </td>
                  <td className="px-4 py-3 tabular-nums font-bold text-slate-900 whitespace-nowrap">
                    {formatSar(inv.balance, locale)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge
                        label={dict.statuses[inv.status]}
                        variant={
                          inv.status === "paid"
                            ? "success"
                            : inv.daysOverdue > 0
                              ? "danger"
                              : inv.status === "partially_paid"
                                ? "warning"
                                : "neutral"
                        }
                      />
                      {inv.disputeFlag && (
                        <StatusBadge label={dict.statuses.disputed} variant="dispute" />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Slide-Over Invoice Drawer */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
          <div className="w-full max-w-md bg-white h-full shadow-2xl p-6 overflow-y-auto flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <div>
                  <h3 className="font-bold text-lg text-slate-900 tabular-nums">
                    {selectedInvoice.externalNumber}
                  </h3>
                  <p className="text-xs text-slate-500">{selectedInvoice.customerName}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5 text-sm">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-900">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {locale === "ar"
                      ? `بيانات مالية للقراءة فقط (${selectedInvoice.sourceLabel})`
                      : `Read-only Financial Source (${selectedInvoice.sourceLabel})`}
                  </span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">{locale === "ar" ? "الإجمالي" : "Total"}</span>
                  <span className="font-semibold tabular-nums">{formatSar(selectedInvoice.total, locale)}</span>
                </div>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-500">{locale === "ar" ? "المدفوع" : "Paid"}</span>
                  <span className="font-semibold tabular-nums">{formatSar(selectedInvoice.paidAmount, locale)}</span>
                </div>
                <div className="flex justify-between text-sm border-t border-slate-200 pt-2">
                  <span className="font-semibold">{locale === "ar" ? "الرصيد المتبقي" : "Balance Due"}</span>
                  <span className="font-bold text-rose-700 tabular-nums">
                    {formatSar(selectedInvoice.balance, locale)}
                  </span>
                </div>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-700">
                  {locale === "ar" ? "بيانات المتابعة (قابلة للتعديل في حصّل)" : "Follow-up Metadata (Editable)"}
                </div>
                <div className="text-xs text-slate-600 flex justify-between">
                  <span>{locale === "ar" ? "المسؤول المكلّف:" : "Assigned To:"}</span>
                  <span className="font-medium text-slate-900">{selectedInvoice.assignedToName}</span>
                </div>
                <div className="text-xs text-slate-600 flex justify-between">
                  <span>{locale === "ar" ? "أمر الشراء / العقد:" : "PO / Contract:"}</span>
                  <span className="font-medium tabular-nums text-slate-900">
                    {selectedInvoice.poNumber ?? "—"}
                  </span>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {locale === "ar" ? "ملاحظات التحصيل الداخلية" : "Internal Collection Notes"}
                  </label>
                  <textarea
                    rows={4}
                    value={followUpNotes}
                    onChange={(e) => setFollowUpNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                </div>

                {drawerMsg && (
                  <div className="rounded-lg bg-teal-50 border border-teal-200 px-3 py-2 text-xs text-teal-900">
                    {drawerMsg}
                  </div>
                )}

                {selectedInvoice.sourceType === "manual" && selectedInvoice.status !== "void" && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-3 space-y-2">
                    <div className="text-xs font-semibold text-rose-800">
                      {locale === "ar" ? "إلغاء فاتورة يدوية (يتطلب سبباً)" : "Void Manual Invoice"}
                    </div>
                    <input
                      type="text"
                      value={voidReason}
                      onChange={(e) => setVoidReason(e.target.value)}
                      placeholder={locale === "ar" ? "اكتب سبب الإلغاء..." : "Reason for voiding..."}
                      className="w-full rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={voidSelectedManualInvoice}
                      className="rounded-md bg-rose-700 px-3 py-1 text-xs text-white cursor-pointer"
                    >
                      {locale === "ar" ? "إلغاء الفاتورة (Void)" : "Void Invoice"}
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {dict.common.cancel}
              </button>
              <button
                type="button"
                onClick={saveFollowUpMetadata}
                className="rounded-lg bg-[#0f3d3e] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f] cursor-pointer"
              >
                {dict.common.save}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Manual Invoice Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleAddManualInvoice}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-bold text-base text-slate-900">{dict.common.addInvoice}</h3>
              <button type="button" onClick={() => setShowAddModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {customers.length === 0 ? (
              <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3">
                {locale === "ar"
                  ? "أضف عميلاً واحداً على الأقل من صفحة العملاء قبل إنشاء فاتورة يدوية."
                  : "Please add at least one customer before creating a manual invoice."}
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <select
                  value={newCustomerId}
                  onChange={(e) => setNewCustomerId(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.legalName}</option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newInvNumber}
                  onChange={(e) => setNewInvNumber(e.target.value)}
                  placeholder={locale === "ar" ? "رقم الفاتورة (مثال: INV-2026-2050)" : "Invoice Number"}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="date"
                    required
                    value={newIssueDate}
                    onChange={(e) => setNewIssueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                  <input
                    type="date"
                    required
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={newTotal}
                  onChange={(e) => setNewTotal(e.target.value)}
                  placeholder={locale === "ar" ? "الإجمالي (ر.س)" : "Total SAR"}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
                <input
                  type="text"
                  value={newPoNumber}
                  onChange={(e) => setNewPoNumber(e.target.value)}
                  placeholder={locale === "ar" ? "رقم أمر الشراء / العقد (اختياري)" : "PO / Contract # (optional)"}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {modalError && (
                  <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-rose-700">
                    {modalError}
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs cursor-pointer"
              >
                {dict.common.cancel}
              </button>
              {customers.length > 0 && (
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0f3d3e] px-4 py-2 text-xs text-white disabled:opacity-60 cursor-pointer"
                >
                  {saving ? "..." : dict.common.save}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

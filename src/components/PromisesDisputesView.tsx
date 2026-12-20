"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { formatSar } from "@/lib/domain/calculations";
import { getDictionary, type Locale } from "@/lib/i18n/dictionaries";
import type {
  CustomerViewModel,
  DisputeViewModel,
  InvoiceViewModel,
  PromiseViewModel,
} from "@/lib/data/types";
import { StatusBadge } from "./StatusBadge";

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function PromisesDisputesView({
  locale,
  initialPromises,
  initialDisputes,
  customers,
  invoices,
  todayIso,
}: {
  locale: Locale;
  initialPromises: PromiseViewModel[];
  initialDisputes: DisputeViewModel[];
  customers: CustomerViewModel[];
  invoices: InvoiceViewModel[];
  todayIso: string;
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const [promises, setPromises] = useState(initialPromises);
  const [disputes, setDisputes] = useState(initialDisputes);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const openInvoices = invoices.filter((i) => i.balance > 0);
  const [showPromiseModal, setShowPromiseModal] = useState(false);
  const [pCustomerId, setPCustomerId] = useState(customers[0]?.id ?? "");
  const [pAmount, setPAmount] = useState("");
  const [pDate, setPDate] = useState(addDaysIso(todayIso, 7));
  const [pNotes, setPNotes] = useState("");

  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [dInvoiceId, setDInvoiceId] = useState(openInvoices[0]?.id ?? "");
  const [dReason, setDReason] = useState("pricing_error");
  const [dAmount, setDAmount] = useState("");
  const [dPauseMode, setDPauseMode] = useState<"disputed_part_only" | "entire_invoice">("entire_invoice");

  async function updatePromise(id: string, action: "fulfill" | "break" | "reschedule", currentDate: string) {
    setFeedback(null);
    const newDate = action === "reschedule" ? addDaysIso(currentDate, 7) : undefined;
    const res = await fetch("/api/promises", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action, newPromisedDate: newDate }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error ?? "Error updating promise" });
      return;
    }

    setPromises((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        if (action === "reschedule") {
          return {
            ...p,
            promisedDate: newDate!,
            rescheduleCount: p.rescheduleCount + 1,
            status: "active",
          };
        }
        return { ...p, status: action === "fulfill" ? "fulfilled" : "broken" };
      }),
    );
    router.refresh();
  }

  async function createPromise(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const amountNum = Number(pAmount);
    const cust = customers.find((c) => c.id === pCustomerId);
    const custInv = openInvoices.find((i) => i.customerId === pCustomerId);
    if (!cust || !Number.isFinite(amountNum) || amountNum <= 0) return;

    if (!custInv) {
      setFeedback({
        type: "error",
        text:
          locale === "ar"
            ? "لا توجد فاتورة مفتوحة لهذا العميل لربط وعد الدفع بها."
            : "No open invoice found for this customer to attach the promise.",
      });
      return;
    }

    const res = await fetch("/api/promises", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customerId: pCustomerId,
        invoiceIds: [custInv.id],
        promisedAmount: amountNum,
        promisedDate: pDate,
        notes: pNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error ?? "Failed to record promise" });
      return;
    }

    setPromises((prev) => [
      {
        id: data.promise.id,
        customerId: pCustomerId,
        customerName: cust.legalName,
        invoiceNumbers: [custInv.externalNumber],
        promisedAmount: amountNum,
        promisedDate: pDate,
        channel: "phone",
        status: "active",
        rescheduleCount: 0,
        maxReschedules: 2,
        notes: pNotes,
      },
      ...prev,
    ]);
    setShowPromiseModal(false);
    setPAmount("");
    setPNotes("");
    router.refresh();
  }

  async function createDispute(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const inv = openInvoices.find((i) => i.id === dInvoiceId);
    const amountNum = Number(dAmount);
    if (!inv || !Number.isFinite(amountNum) || amountNum <= 0) return;

    const res = await fetch("/api/disputes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        invoiceId: dInvoiceId,
        reasonCode: dReason,
        disputedAmount: amountNum,
        pauseMode: dPauseMode,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error ?? "Failed to open dispute" });
      return;
    }

    setDisputes((prev) => [
      {
        id: data.dispute.id,
        invoiceId: inv.id,
        invoiceNumber: inv.externalNumber,
        customerName: inv.customerName,
        reasonCode: dReason,
        disputedAmount: Math.min(amountNum, inv.balance),
        invoiceBalance: inv.balance,
        pauseMode: dPauseMode,
        status: "open",
        targetResolutionDate: data.dispute.target_resolution_date ?? "—",
        ownerName: "—",
      },
      ...prev,
    ]);
    setShowDisputeModal(false);
    setDAmount("");
    router.refresh();
  }

  async function resolveDispute(id: string) {
    setFeedback(null);
    const res = await fetch("/api/disputes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "resolved_accepted" }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error ?? "Failed to resolve dispute" });
      return;
    }
    setDisputes((prev) =>
      prev.map((d) => (d.id === id ? { ...d, status: "resolved_accepted" } : d)),
    );
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{dict.nav.promisesDisputes}</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {locale === "ar"
              ? "إدارة وعود الدفع (مع حد إعادة الجدولة لمنع المماطلة) والنزاعات التي توقف التذكير حسب باقتك."
              : "Manage Payment Promises (with anti-stall reschedule caps) and invoice disputes."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowPromiseModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f3d3e] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{dict.common.recordPromise}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setShowDisputeModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-violet-300 bg-violet-50 px-3.5 py-2 text-xs font-medium text-violet-900 hover:bg-violet-100 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{dict.common.openDispute}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            feedback.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Promises */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h2 className="font-bold text-base text-slate-900">
            {locale === "ar" ? "وعود الدفع (Promises to Pay)" : "Payment Promises"}
          </h2>
          {promises.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              {locale === "ar" ? "لا توجد وعود دفع مسجلة بعد." : "No payment promises yet."}
            </p>
          ) : (
            <div className="space-y-3">
              {promises.map((p) => (
                <div key={p.id} className="rounded-lg border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-sm text-slate-900">{p.customerName}</div>
                      <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                        {p.invoiceNumbers.join(", ") || "—"} · {p.promisedDate}
                      </div>
                    </div>
                    <StatusBadge
                      label={
                        p.status === "fulfilled"
                          ? dict.statuses.fulfilled
                          : p.status === "broken"
                            ? dict.statuses.broken
                            : dict.statuses.active
                      }
                      variant={
                        p.status === "fulfilled"
                          ? "success"
                          : p.status === "broken"
                            ? "danger"
                            : "warning"
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatSar(p.promisedAmount, locale)}
                    </span>
                    <span className="text-slate-500 tabular-nums">
                      {locale === "ar"
                        ? `إعادة الجدولة: ${p.rescheduleCount} / ${p.maxReschedules}`
                        : `Reschedules: ${p.rescheduleCount} / ${p.maxReschedules}`}
                    </span>
                  </div>
                  {p.notes && <p className="text-xs text-slate-600">{p.notes}</p>}

                  {p.status === "active" && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => updatePromise(p.id, "fulfill", p.promisedDate)}
                        className="rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 cursor-pointer"
                      >
                        {locale === "ar" ? "تأكيد التحقيق" : "Fulfill"}
                      </button>
                      <button
                        type="button"
                        onClick={() => updatePromise(p.id, "reschedule", p.promisedDate)}
                        className="rounded-md bg-slate-50 border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        {locale === "ar" ? "إعادة جدولة (+7 أيام)" : "Reschedule (+7d)"}
                      </button>
                      <button
                        type="button"
                        onClick={() => updatePromise(p.id, "break", p.promisedDate)}
                        className="rounded-md bg-rose-50 border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-700 cursor-pointer"
                      >
                        {locale === "ar" ? "تسجيل نقض" : "Mark Broken"}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Disputes */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <h2 className="font-bold text-base text-slate-900">
            {locale === "ar" ? "النزاعات والاعتراضات (Disputes)" : "Disputes & Objections"}
          </h2>
          {disputes.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              {locale === "ar" ? "لا توجد نزاعات مسجلة بعد." : "No disputes recorded yet."}
            </p>
          ) : (
            <div className="space-y-3">
              {disputes.map((d) => {
                const collectible =
                  d.pauseMode === "entire_invoice" ? 0 : Math.max(d.invoiceBalance - d.disputedAmount, 0);
                return (
                  <div
                    key={d.id}
                    className="rounded-lg border border-violet-200 bg-violet-50/30 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-slate-900">{d.customerName}</div>
                        <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                          {d.invoiceNumber} · {d.reasonCode}
                        </div>
                      </div>
                      <StatusBadge
                        label={
                          d.status === "resolved_accepted"
                            ? locale === "ar"
                              ? "تم الحل"
                              : "Resolved"
                            : dict.statuses.disputed
                        }
                        variant={d.status === "resolved_accepted" ? "success" : "dispute"}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3 rounded-lg bg-white border border-slate-200 p-3 text-xs">
                      <div>
                        <div className="text-slate-500">
                          {locale === "ar" ? "المبلغ المتنازع عليه (موقوف)" : "Disputed (Paused)"}
                        </div>
                        <div className="font-bold text-violet-700 tabular-nums mt-0.5">
                          {formatSar(d.disputedAmount, locale)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-500">
                          {locale === "ar" ? "الجزء القابل للتحصيل فوراً" : "Collectible Remainder"}
                        </div>
                        <div className="font-bold text-emerald-700 tabular-nums mt-0.5">
                          {formatSar(collectible, locale)}
                        </div>
                      </div>
                    </div>
                    {d.status !== "resolved_accepted" && (
                      <button
                        type="button"
                        onClick={() => resolveDispute(d.id)}
                        className="rounded-md bg-white border border-violet-300 px-3 py-1 text-xs font-medium text-violet-800 hover:bg-violet-50 cursor-pointer"
                      >
                        {locale === "ar" ? "إغلاق وحل النزاع" : "Resolve Dispute"}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Add Promise Modal */}
      {showPromiseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={createPromise}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-bold text-base">{dict.common.recordPromise}</h3>
              <button type="button" onClick={() => setShowPromiseModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {customers.length === 0 ? (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                {locale === "ar" ? "أضف عميلاً وفاتورة مفتوحة أولاً." : "Add a customer and open invoice first."}
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <select
                  value={pCustomerId}
                  onChange={(e) => setPCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.legalName}</option>
                  ))}
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={pAmount}
                  onChange={(e) => setPAmount(e.target.value)}
                  placeholder={locale === "ar" ? "المبلغ الموعود (ر.س)" : "Promised Amount SAR"}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
                <input
                  type="date"
                  required
                  value={pDate}
                  onChange={(e) => setPDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
                <textarea
                  rows={2}
                  value={pNotes}
                  onChange={(e) => setPNotes(e.target.value)}
                  placeholder={locale === "ar" ? "ملاحظة (اختياري)" : "Note"}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPromiseModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs cursor-pointer"
              >
                {dict.common.cancel}
              </button>
              {customers.length > 0 && (
                <button
                  type="submit"
                  className="rounded-lg bg-[#0f3d3e] px-4 py-2 text-xs text-white cursor-pointer"
                >
                  {dict.common.save}
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {/* Open Dispute Modal */}
      {showDisputeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={createDispute}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-bold text-base">{dict.common.openDispute}</h3>
              <button type="button" onClick={() => setShowDisputeModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {openInvoices.length === 0 ? (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                {locale === "ar" ? "لا توجد فواتير مفتوحة لفتح نزاع عليها." : "No open invoices to dispute."}
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                <select
                  value={dInvoiceId}
                  onChange={(e) => setDInvoiceId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {openInvoices.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.externalNumber} — {i.customerName} ({formatSar(i.balance, locale)})
                    </option>
                  ))}
                </select>
                <select
                  value={dReason}
                  onChange={(e) => setDReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="pricing_error">{locale === "ar" ? "خطأ في السعر" : "Pricing Error"}</option>
                  <option value="quantity_mismatch">{locale === "ar" ? "اختلاف كمية" : "Quantity Mismatch"}</option>
                  <option value="service_quality">{locale === "ar" ? "جودة الخدمة" : "Service Quality"}</option>
                  <option value="not_delivered">{locale === "ar" ? "لم يُسلّم" : "Not Delivered"}</option>
                  <option value="missing_po_or_approval">{locale === "ar" ? "نقص أمر شراء / اعتماد" : "Missing PO / Approval"}</option>
                </select>
                <input
                  type="number"
                  required
                  min={1}
                  step="0.01"
                  value={dAmount}
                  onChange={(e) => setDAmount(e.target.value)}
                  placeholder={locale === "ar" ? "المبلغ المتنازع عليه (ر.س)" : "Disputed Amount SAR"}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
                <select
                  value={dPauseMode}
                  onChange={(e) => setDPauseMode(e.target.value as typeof dPauseMode)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="entire_invoice">
                    {locale === "ar" ? "إيقاف كامل الفاتورة (متاح للجميع)" : "Pause Entire Invoice (All Plans)"}
                  </option>
                  <option value="disputed_part_only">
                    {locale === "ar"
                      ? "إيقاف الجزء المتنازع عليه فقط (Business+)"
                      : "Pause Disputed Part Only (Business+)"}
                  </option>
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowDisputeModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs cursor-pointer"
              >
                {dict.common.cancel}
              </button>
              {openInvoices.length > 0 && (
                <button
                  type="submit"
                  className="rounded-lg bg-violet-700 px-4 py-2 text-xs text-white cursor-pointer"
                >
                  {dict.common.save}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

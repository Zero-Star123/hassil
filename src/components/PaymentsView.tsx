"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Calculator, RotateCcw, Plus, X } from "lucide-react";
import { formatSar } from "@/lib/domain/calculations";
import { getDictionary, type Locale } from "@/lib/i18n/dictionaries";
import type { CustomerViewModel, PaymentViewModel } from "@/lib/data/types";
import { StatusBadge } from "./StatusBadge";

export function PaymentsView({
  locale,
  payments: initialPayments,
  customers,
  todayIso,
}: {
  locale: Locale;
  payments: PaymentViewModel[];
  customers: CustomerViewModel[];
  todayIso: string;
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const [payments, setPayments] = useState(initialPayments);
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [suggestion, setSuggestion] = useState<{
    allocations: Array<{ invoiceId: string; invoiceNumber: string; allocatedAmount: number }>;
    unallocatedAmount: number;
  } | null>(null);
  const [reverseTarget, setReverseTarget] = useState<PaymentViewModel | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const reversedOriginalIds = new Set(
    payments.map((p) => p.reversedPaymentId).filter((v): v is string => Boolean(v)),
  );

  async function calculateFifo() {
    const parsed = Number(amount);
    if (!customerId || !Number.isFinite(parsed) || parsed <= 0) return;
    setFeedback(null);
    const res = await fetch("/api/payments/suggest-fifo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customerId, paymentAmount: parsed }),
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: "error", text: data.error ?? "FIFO calculation failed" });
      return;
    }
    setSuggestion(data);
  }

  async function recordFollowUpPayment() {
    const parsed = Number(amount);
    const cust = customers.find((c) => c.id === customerId);
    if (!cust || !Number.isFinite(parsed) || parsed <= 0) return;
    setBusy(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          amount: parsed,
          paymentDate: todayIso,
          referenceNo: referenceNo.trim() || null,
          allocations: suggestion?.allocations.map((a) => ({
            invoiceId: a.invoiceId,
            allocatedAmount: a.allocatedAmount,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error ?? "Failed to record payment" });
        return;
      }

      setPayments((prev) => [
        {
          id: data.payment.id,
          customerId,
          customerName: cust.legalName,
          amount: parsed,
          unallocatedAmount: Number(data.payment.unallocated_amount ?? suggestion?.unallocatedAmount ?? parsed),
          paymentDate: todayIso,
          method: data.payment.method ?? "bank_transfer",
          referenceNo: data.payment.reference_no ?? "—",
          matchStatus: "unmatched",
          reversedPaymentId: null,
          reversalReason: null,
          allocatedInvoices:
            suggestion?.allocations.map((a) => ({
              invoiceNumber: a.invoiceNumber,
              amount: a.allocatedAmount,
            })) ?? [],
        },
        ...prev,
      ]);

      setFeedback({
        type: "ok",
        text:
          locale === "ar"
            ? "تم تسجيل دفعة المتابعة بحالة (بانتظار المطابقة) وإيقاف التذكيرات فوراً."
            : "Follow-up payment recorded as Unmatched; reminders paused.",
      });
      setReferenceNo("");
      setAmount("");
      setSuggestion(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function submitReversal(e: React.FormEvent) {
    e.preventDefault();
    if (!reverseTarget || reverseReason.trim().length < 3) return;
    setBusy(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/payments/reverse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paymentId: reverseTarget.id, reason: reverseReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error ?? "Reversal failed" });
        return;
      }

      setPayments((prev) => [
        {
          id: data.reversal.id,
          customerId: reverseTarget.customerId,
          customerName: reverseTarget.customerName,
          amount: -Math.abs(reverseTarget.amount),
          unallocatedAmount: 0,
          paymentDate: todayIso,
          method: reverseTarget.method,
          referenceNo: data.reversal.reference_no ?? `REV-${reverseTarget.referenceNo}`,
          matchStatus: "matched",
          reversedPaymentId: reverseTarget.id,
          reversalReason: reverseReason.trim(),
          allocatedInvoices: [],
        },
        ...prev,
      ]);

      setReverseTarget(null);
      setReverseReason("");
      setFeedback({
        type: "ok",
        text:
          locale === "ar"
            ? "تم إنشاء قيد عكسي وإعادة أرصدة الفواتير المخصصة دون حذف الدفعة الأصلية."
            : "Immutable reversal created and allocated invoice balances restored.",
      });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{dict.nav.payments}</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          {locale === "ar"
            ? "الدفعة المسجلة داخل حصّل تُعامل كـ«بانتظار المطابقة (Unmatched)» وتوقف التذكير فوراً لحين ورودها من النظام المحاسبي."
            : "Payments logged inside HASSIL start as Unmatched and freeze reminders immediately until synced."}
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2 text-xs ${
            feedback.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* FIFO Allocator & Record Unmatched Payment */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Calculator className="w-5 h-5 text-teal-800" />
          <h2 className="font-bold text-base text-slate-900">
            {locale === "ar"
              ? "حاسبة توزيع الدفعة (FIFO) وتسجيل دفعة متابعة"
              : "FIFO Allocation Calculator & Follow-up Payment Entry"}
          </h2>
        </div>

        {customers.length === 0 ? (
          <p className="text-xs text-slate-500">
            {locale === "ar"
              ? "أضف عميلاً وفاتورة أولاً لتفعيل توزيع الدفعات."
              : "Add a customer and invoice first to allocate payments."}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setSuggestion(null);
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.legalName}</option>
              ))}
            </select>

            <input
              type="number"
              min={1}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              placeholder={locale === "ar" ? "المبلغ (ر.س)" : "Amount SAR"}
            />

            <input
              type="text"
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder={locale === "ar" ? "المرجع البنكي (اختياري)" : "Bank Ref"}
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={calculateFifo}
                disabled={busy}
                className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                {locale === "ar" ? "اقتراح FIFO" : "FIFO"}
              </button>
              <button
                type="button"
                onClick={recordFollowUpPayment}
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#0f3d3e] px-3 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{locale === "ar" ? "تسجيل" : "Record"}</span>
              </button>
            </div>
          </div>
        )}

        {suggestion && (
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 space-y-2 text-xs">
            {suggestion.allocations.length === 0 ? (
              <p className="text-slate-600">
                {locale === "ar" ? "لا توجد فواتير مفتوحة لهذا العميل." : "No open invoices for this customer."}
              </p>
            ) : (
              suggestion.allocations.map((a) => (
                <div key={a.invoiceId} className="flex justify-between font-medium text-slate-800">
                  <span className="tabular-nums">{a.invoiceNumber}</span>
                  <span className="tabular-nums text-emerald-700">
                    {formatSar(a.allocatedAmount, locale)}
                  </span>
                </div>
              ))
            )}
            {suggestion.unallocatedAmount > 0 && (
              <div className="flex justify-between border-t border-slate-200 pt-2 text-amber-700 font-semibold">
                <span>{locale === "ar" ? "فائض غير مخصص (رصيد دائن للعميل):" : "Unallocated Credit Surplus:"}</span>
                <span className="tabular-nums">{formatSar(suggestion.unallocatedAmount, locale)}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Payments Table or Empty State */}
      <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-x-auto">
        {payments.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              {locale === "ar" ? "لا توجد دفعات مسجلة بعد" : "No payments recorded yet"}
            </p>
            <p className="text-xs text-slate-500">
              {locale === "ar"
                ? "استخدم النموذج أعلاه لتسجيل دفعة وتوزيعها على الفواتير المفتوحة بنظام FIFO."
                : "Use the form above to record a payment and allocate it FIFO."}
            </p>
          </div>
        ) : (
          <table className="w-full text-sm text-start">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "العميل" : "Customer"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "المرجع" : "Reference"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "الفواتير المخصصة" : "Allocated"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "التاريخ" : "Date"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "المبلغ" : "Amount"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "المطابقة" : "Reconciliation"}</th>
                <th className="px-4 py-3 text-start">{locale === "ar" ? "إجراء" : "Action"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => {
                const isAlreadyReversed = reversedOriginalIds.has(p.id);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.customerName}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-600">
                      <div>{p.referenceNo}</div>
                      {p.reversalReason && (
                        <div className="text-[11px] text-rose-600">{p.reversalReason}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {p.allocatedInvoices.length > 0
                        ? p.allocatedInvoices.map((a) => `${a.invoiceNumber}`).join(", ")
                        : "—"}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600">{p.paymentDate}</td>
                    <td
                      className={`px-4 py-3 tabular-nums font-bold ${
                        p.amount < 0 ? "text-rose-700" : "text-slate-900"
                      }`}
                    >
                      {formatSar(p.amount, locale)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        label={
                          p.amount < 0
                            ? locale === "ar"
                              ? "قيد عكسي"
                              : "Reversal"
                            : isAlreadyReversed
                              ? locale === "ar"
                                ? "تم عكسها"
                                : "Reversed"
                              : dict.statuses[p.matchStatus === "matched" ? "matched" : "unmatched"]
                        }
                        variant={
                          p.amount < 0
                            ? "danger"
                            : isAlreadyReversed
                              ? "neutral"
                              : p.matchStatus === "matched"
                                ? "success"
                                : "warning"
                        }
                      />
                    </td>
                    <td className="px-4 py-3">
                      {p.amount > 0 && !isAlreadyReversed && (
                        <button
                          type="button"
                          onClick={() => setReverseTarget(p)}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>{locale === "ar" ? "عكس قيد" : "Reverse"}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Immutable Reversal Modal */}
      {reverseTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={submitReversal}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-bold text-base text-rose-800">
                {locale === "ar" ? "عكس دفعة بقيد معاكس" : "Create Immutable Reversal"}
              </h3>
              <button type="button" onClick={() => setReverseTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              {locale === "ar"
                ? `لن تُحذف الدفعة الأصلية (${reverseTarget.referenceNo}) بقيمة ${formatSar(reverseTarget.amount, locale)}، بل سيُسجّل قيد عكسي موثق بالسبب وتُستعاد أرصدة الفواتير.`
                : `Original payment ${reverseTarget.referenceNo} stays visible; a negative reversal entry will be logged and invoice balances restored.`}
            </p>
            <textarea
              required
              minLength={3}
              rows={3}
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder={
                locale === "ar"
                  ? "سبب العكس الإلزامي (مثال: حوالة مرتجعة أو خطأ مرجع)..."
                  : "Mandatory reversal reason..."
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReverseTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs cursor-pointer"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs text-white disabled:opacity-60 cursor-pointer"
              >
                {locale === "ar" ? "اعتماد القيد العكسي" : "Confirm Reversal"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Play, ShieldAlert, MessageSquare, Save, History } from "lucide-react";
import { formatSar } from "@/lib/domain/calculations";
import { getDictionary, type Locale } from "@/lib/i18n/dictionaries";
import type { ReminderDryRunItem } from "@/app/api/reminders/dry-run/route";
import type { ReminderJobViewModel, ReminderRuleViewModel } from "@/lib/data/types";
import { StatusBadge } from "./StatusBadge";
import { CustomWhatsAppPanel } from "./CustomWhatsAppPanel";

const SKIP_LABELS: Record<string, { ar: string; en: string }> = {
  active_promise: { ar: "يوجد وعد دفع نشط", en: "Active Payment Promise" },
  active_dispute: { ar: "نزاع مفتوح على كامل الرصيد", en: "Active Full Dispute" },
  contact_opted_out: { ar: "عميل VIP / عدم التواصل الآلي", en: "VIP / Do Not Auto-Contact" },
  missing_whatsapp_opt_in: { ar: "لم تُوثق موافقة واتساب (Opt-in)", en: "Missing WhatsApp Opt-in" },
  below_min_balance: { ar: "أقل من الحد الأدنى", en: "Below Minimum Balance" },
  cooldown_active: { ar: "فترة تهدئة 48 ساعة", en: "Cooldown Active" },
  stale_sync_over_48h: { ar: "تعطل مزامنة > 48 ساعة", en: "Sync Stale > 48h" },
  outside_working_window: { ar: "خارج نافذة العمل السعودية", en: "Outside Work Window" },
};

const UTILITY_TEMPLATES = [
  {
    stage: "-5d",
    titleAr: "تذكير ودي قبل الاستحقاق",
    titleEn: "Pre-due Friendly Notice",
    bodyAr: "السلام عليكم {{contact}}، نذكّركم بأن الفاتورة رقم {{invoice}} بمبلغ {{amount}} ريال تستحق بتاريخ {{due_date}}. شكراً لتعاونكم.",
  },
  {
    stage: "0d",
    titleAr: "تذكير يوم الاستحقاق",
    titleEn: "Due Date Notice",
    bodyAr: "السلام عليكم {{contact}}، يحين اليوم استحقاق الفاتورة رقم {{invoice}} بمبلغ {{amount}} ريال. نرجو تزويدنا بإيصال السداد عند التحويل.",
  },
  {
    stage: "+3d",
    titleAr: "متابعة هادئة بعد التأخر",
    titleEn: "Gentle Overdue Follow-up",
    bodyAr: "السلام عليكم {{contact}}، الفاتورة رقم {{invoice}} بمبلغ {{amount}} ريال تجاوزت موعد الاستحقاق. إن كان السداد قد تم فنأمل مشاركة المرجع، وإن كانت هناك ملاحظة فنرجو إبلاغنا.",
  },
  {
    stage: "+7d",
    titleAr: "متابعة رسمية (دون تهديد)",
    titleEn: "Formal Factual Follow-up",
    bodyAr: "السلام عليكم {{contact}}، لا تزال الفاتورة رقم {{invoice}} بمبلغ {{amount}} ريال مفتوحة منذ 7 أيام بعد الاستحقاق. نأمل تأكيد موعد السداد المتوقع لتحديث السجلات.",
  },
];

export function RemindersView({
  locale,
  initialRule,
  recentJobs,
  whatsappUsed,
  whatsappLimit,
}: {
  locale: Locale;
  initialRule: ReminderRuleViewModel | null;
  recentJobs: ReminderJobViewModel[];
  whatsappUsed: number;
  whatsappLimit: number;
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [dryRunError, setDryRunError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    eligibleCount: number;
    skippedCount: number;
    totalEstimatedCostSar: number;
    items: ReminderDryRunItem[];
  } | null>(null);

  const [minBalanceSar, setMinBalanceSar] = useState(String(initialRule?.minBalanceSar ?? 50));
  const [cooldownHours, setCooldownHours] = useState(String(initialRule?.cooldownHours ?? 48));
  const [isActive, setIsActive] = useState(initialRule?.isActive ?? true);
  const [savingRule, setSavingRule] = useState(false);
  const [ruleFeedback, setRuleFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  async function saveRule(e: React.FormEvent) {
    e.preventDefault();
    setSavingRule(true);
    setRuleFeedback(null);
    try {
      const res = await fetch("/api/reminders/rules", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          minBalanceSar: Number(minBalanceSar),
          cooldownHours: Number(cooldownHours),
          isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRuleFeedback({ type: "error", text: data.error ?? "Failed to update rule" });
        return;
      }
      setRuleFeedback({
        type: "ok",
        text: locale === "ar" ? "تم تحديث قواعد التذكير بنجاح." : "Reminder rules saved.",
      });
      router.refresh();
    } finally {
      setSavingRule(false);
    }
  }

  async function runDryRun() {
    setLoading(true);
    setDryRunError(null);
    try {
      const res = await fetch("/api/reminders/dry-run", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setDryRunError(data.error ?? "Dry-run failed");
      } else {
        setResult(data);
      }
    } catch {
      setDryRunError(locale === "ar" ? "تعذر الاتصال بالخادم" : "Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{dict.nav.reminders}</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {locale === "ar"
              ? `قوالب واتساب خدمية معتمدة (≈ 0.0401 ر.س/رسالة) · الرصيد المستهلك هذا الشهر: ${whatsappUsed} / ${whatsappLimit}`
              : `Utility WhatsApp templates (~SAR 0.0401/msg) · Usage this month: ${whatsappUsed} / ${whatsappLimit}`}
          </p>
        </div>

        <button
          type="button"
          onClick={runDryRun}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0f3d3e] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
        >
          <Play className="w-4 h-4" />
          <span>
            {loading
              ? locale === "ar"
                ? "جاري الفحص..."
                : "Evaluating..."
              : dict.common.runDryRun}
          </span>
        </button>
      </div>

      {dryRunError && (
        <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs text-rose-800">
          {dryRunError}
        </div>
      )}

      {/* Rule Editor & Meta Guard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={saveRule} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
              <MessageSquare className="w-4 h-4 text-teal-800" />
              <span>{locale === "ar" ? "إعدادات قاعدة التذكير الافتراضية" : "Default Reminder Rule"}</span>
            </div>
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>{isActive ? (locale === "ar" ? "مفعّلة" : "Active") : (locale === "ar" ? "موقوفة" : "Paused")}</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {locale === "ar" ? "الحد الأدنى للرصيد (ر.س)" : "Min Balance (SAR)"}
              </label>
              <input
                type="number"
                min={0}
                step="1"
                value={minBalanceSar}
                onChange={(e) => setMinBalanceSar(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                {locale === "ar" ? "فترة التهدئة (ساعة)" : "Cooldown (Hours)"}
              </label>
              <input
                type="number"
                min={12}
                max={336}
                value={cooldownHours}
                onChange={(e) => setCooldownHours(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          {ruleFeedback && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                ruleFeedback.type === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-teal-50 border-teal-200 text-teal-900"
              }`}
            >
              {ruleFeedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={savingRule}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f3d3e] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{locale === "ar" ? "حفظ القاعدة" : "Save Rule"}</span>
          </button>
        </form>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5 space-y-2.5 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-bold text-sm">
            <ShieldAlert className="w-4 h-4 text-amber-700" />
            <span>
              {locale === "ar"
                ? "ضبط تصنيف Meta: خدمي (Utility) لا تسويقي (Marketing)"
                : "Meta Classification Guard: Utility (~0.04 SAR) vs Marketing (~0.22 SAR)"}
            </span>
          </div>
          <p>
            {locale === "ar"
              ? "يمنع النظام أي عبارة ترويجية أو تهديد في القوالب لتفادي تصنيف Meta التسويقي الأغلى بـ 5 أضعاف، كما يجري فحص رصيد لحظي قبل الإرسال. يتطلب الإرسال الحي تهيئة مفاتيح META_* و RESEND_API_KEY."
              : "Templates stay strictly factual to preserve Utility pricing. Live sending requires META_* and RESEND_API_KEY server variables."}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {(initialRule?.steps ?? []).map((step) => (
              <span
                key={step.stage_key}
                className="rounded-md bg-white border border-amber-200 px-2 py-0.5 font-medium text-amber-900 tabular-nums"
              >
                {step.offset_days >= 0 ? `+${step.offset_days}d` : `${step.offset_days}d`} · {step.channel}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Live Dry-run Output */}
      {result && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <StatusBadge
              label={`${locale === "ar" ? "ستُرسل فعلياً" : "Eligible"}: ${result.eligibleCount}`}
              variant="success"
            />
            <StatusBadge
              label={`${locale === "ar" ? "موقوفة بقواعد الأمان" : "Safely Skipped"}: ${result.skippedCount}`}
              variant="warning"
            />
            <StatusBadge
              label={`${locale === "ar" ? "التكلفة التقديرية لـ Meta" : "Est. Meta Cost"}: ${result.totalEstimatedCostSar} ${dict.common.sar}`}
              variant="primary"
            />
          </div>

          {result.items.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {locale === "ar"
                ? "لا توجد فواتير مفتوحة لتقييمها حالياً."
                : "No open invoices to evaluate right now."}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {result.items.map((item) => (
                <div key={item.invoiceId} className="py-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-sm text-slate-900 tabular-nums">
                        {item.invoiceNumber}
                      </span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="text-sm text-slate-700">{item.customerName}</span>
                      <span className="mx-2 text-slate-300">·</span>
                      <span className="text-xs font-semibold tabular-nums text-slate-900">
                        {formatSar(item.collectibleBalance, locale)}
                      </span>
                    </div>

                    {item.eligible ? (
                      <StatusBadge
                        label={locale === "ar" ? "مؤهلة للإرسال (Utility)" : "Eligible (Utility)"}
                        variant="success"
                      />
                    ) : (
                      <StatusBadge
                        label={
                          SKIP_LABELS[item.skipReason ?? ""]?.[locale] ??
                          item.skipReason ??
                          "Skipped"
                        }
                        variant="warning"
                      />
                    )}
                  </div>

                  <div className="rounded-lg bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
                    {item.previewMessage}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Business+ Custom WhatsApp Number */}
      <CustomWhatsAppPanel locale={locale} />

      {/* Utility Templates Library */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="font-bold text-base text-slate-900">
          {locale === "ar" ? "قوالب التذكير الخدمية (Meta Utility)" : "Utility Reminder Templates"}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {UTILITY_TEMPLATES.map((tpl) => (
            <div key={tpl.stage} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">
                  {locale === "ar" ? tpl.titleAr : tpl.titleEn}
                </span>
                <StatusBadge label={tpl.stage} variant="primary" />
              </div>
              <p className="text-slate-700 leading-relaxed">{tpl.bodyAr}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Jobs Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-teal-800" />
          <h2 className="font-bold text-base text-slate-900">
            {locale === "ar" ? "سجل التذكيرات الأخير" : "Recent Reminder Log"}
          </h2>
        </div>
        {recentJobs.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            {locale === "ar" ? "لا توجد رسائل تذكير مرسلة بعد." : "No reminder jobs logged yet."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "الفاتورة" : "Invoice"}</th>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "العميل" : "Customer"}</th>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "القناة" : "Channel"}</th>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "الحالة" : "Status"}</th>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "الوقت" : "Time"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentJobs.map((j) => (
                  <tr key={j.id}>
                    <td className="px-3 py-2 tabular-nums font-medium">{j.invoiceNumber}</td>
                    <td className="px-3 py-2">{j.customerName}</td>
                    <td className="px-3 py-2">{j.channel}</td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        label={j.skipReason ? `${j.status}: ${j.skipReason}` : j.status}
                        variant={
                          j.status === "sent" || j.status === "delivered"
                            ? "success"
                            : j.status === "failed"
                              ? "danger"
                              : "warning"
                        }
                      />
                    </td>
                    <td className="px-3 py-2 tabular-nums text-slate-500">
                      {j.createdAt.slice(0, 16).replace("T", " ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

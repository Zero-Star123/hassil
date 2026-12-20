import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { formatSar } from "@/lib/domain/calculations";
import { getDictionary, type Locale } from "@/lib/i18n/dictionaries";
import type { WorkspaceSnapshot } from "@/lib/data/types";
import { StatusBadge } from "./StatusBadge";

export function DashboardView({
  locale,
  snapshot,
}: {
  locale: Locale;
  snapshot: WorkspaceSnapshot;
}) {
  const dict = getDictionary(locale);
  const { kpis } = snapshot;

  const matchedCollected = snapshot.payments
    .filter((p) => p.matchStatus === "matched")
    .reduce((acc, p) => acc + p.amount, 0);
  const unmatchedCollected = snapshot.payments
    .filter((p) => p.matchStatus === "unmatched")
    .reduce((acc, p) => acc + p.amount, 0);

  const buckets = [
    { label: locale === "ar" ? "جارية (غير مستحقة)" : "Current", value: kpis.agingBuckets.current, color: "bg-emerald-500" },
    { label: locale === "ar" ? "1 – 30 يوماً" : "1–30 Days", value: kpis.agingBuckets.days1to30, color: "bg-amber-400" },
    { label: locale === "ar" ? "31 – 60 يوماً" : "31–60 Days", value: kpis.agingBuckets.days31to60, color: "bg-orange-500" },
    { label: locale === "ar" ? "61 – 90 يوماً" : "61–90 Days", value: kpis.agingBuckets.days61to90, color: "bg-rose-500" },
    { label: locale === "ar" ? "+90 يوماً" : "90+ Days", value: kpis.agingBuckets.days90Plus, color: "bg-rose-700" },
  ];
  const maxBucket = Math.max(...buckets.map((b) => b.value), 1);

  const topOverdue = [...snapshot.invoices]
    .filter((i) => i.daysOverdue > 0 && i.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 5);

  const actionQueue = [
    ...snapshot.promises
      .filter((p) => p.status === "broken" || p.status === "active")
      .map((p) => ({
        id: p.id,
        title:
          p.status === "broken"
            ? `${locale === "ar" ? "وعد دفع منقوض" : "Broken Promise"} — ${p.customerName}`
            : `${locale === "ar" ? "وعد دفع قادم" : "Upcoming Promise"} (${p.promisedDate}) — ${p.customerName}`,
        amount: p.promisedAmount,
        href: "/promises-disputes",
        variant: (p.status === "broken" ? "danger" : "warning") as "danger" | "warning",
      })),
    ...snapshot.disputes
      .filter((d) => d.status === "open" || d.status === "under_review")
      .map((d) => ({
        id: d.id,
        title: `${locale === "ar" ? "نزاع مفتوح" : "Open Dispute"} (${d.invoiceNumber}) — ${d.customerName}`,
        amount: d.disputedAmount,
        href: "/promises-disputes",
        variant: "dispute" as const,
      })),
  ];

  const isEmpty = snapshot.invoices.length === 0 && snapshot.customers.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{dict.nav.dashboard}</h1>
          <p className="text-sm text-slate-600 mt-0.5">{dict.tagline}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/invoices"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f3d3e] px-4 py-2 text-sm font-medium text-white hover:bg-[#0b2e2f] transition-colors"
          >
            <span>{dict.common.importCsv}</span>
            <ArrowUpRight className="w-4 h-4" />
          </Link>
          <Link
            href="/reminders"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <span>{dict.common.runDryRun}</span>
          </Link>
        </div>
      </div>

      {/* 3-Step Onboarding Checklist for Brand-New Live Workspaces */}
      {isEmpty && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-bold text-base text-[#0f3d3e]">
              {locale === "ar"
                ? "ابدأ خلال دقيقة — 3 خطوات لتشغيل لوحة التحصيل"
                : "Get started in 1 minute — 3 quick steps"}
            </h2>
            <p className="text-xs text-slate-600">
              {locale === "ar"
                ? "بمجرد استيراد فواتيرك أو ربط برنامج المحاسبة، تُحسب جميع المؤشرات (DSO, CEI, أعمار الديون) تلقائياً."
                : "Once invoices are imported or synced, KPIs, aging buckets, and reminders calculate automatically."}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <Link
              href="/invoices"
              className="rounded-xl border border-teal-200 bg-white p-4 hover:border-teal-600 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs font-bold text-[#0f3d3e]">
                <span>{locale === "ar" ? "1. استيراد فواتيرك (CSV)" : "1. Import Invoices (CSV)"}</span>
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <p className="text-[11px] text-slate-600">
                {locale === "ar"
                  ? "ارفع حتى 20,000 فاتورة دفعة واحدة مع فحص التكرار وإنشاء العملاء تلقائياً."
                  : "Upload up to 20,000 invoices with duplicate checks and auto-created customers."}
              </p>
            </Link>
            <Link
              href="/integrations"
              className="rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                <span>{locale === "ar" ? "2. ربط برنامجك المحاسبي" : "2. Connect Accounting"}</span>
                <ArrowUpRight className="w-4 h-4 text-teal-800" />
              </div>
              <p className="text-[11px] text-slate-600">
                {locale === "ar"
                  ? "اربط Wafeq بمفتاح API أو Zoho Books السعودية بصلاحية قراءة فقط."
                  : "Link Wafeq API key or Zoho Books SA in read-only mode."}
              </p>
            </Link>
            <Link
              href="/customers"
              className="rounded-xl border border-slate-200 bg-white p-4 hover:border-teal-600 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                <span>{locale === "ar" ? "3. أو أضف عميلاً يدوياً" : "3. Or Add Manually"}</span>
                <UserPlus className="w-4 h-4 text-teal-800" />
              </div>
              <p className="text-[11px] text-slate-600">
                {locale === "ar"
                  ? "سجّل أول عميل أو مستأجر مع حالة موافقة واتساب (Opt-in)."
                  : "Add your first customer or tenant with WhatsApp opt-in status."}
              </p>
            </Link>
          </div>
        </div>
      )}

      {/* Primary 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{dict.kpi.totalReceivables}</span>
            <TrendingUp className="w-4 h-4 text-teal-800" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap">
            {formatSar(kpis.totalReceivables, locale)}
          </div>
          <div className="mt-2 text-xs text-slate-500 flex items-center justify-between gap-2">
            <span>{locale === "ar" ? "تستحق خلال 7 أيام" : "Due in 7d"}</span>
            <span className="font-semibold text-slate-700 tabular-nums whitespace-nowrap">
              {formatSar(kpis.dueSoon7DaysAmount, locale)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-rose-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-rose-700">
            <span>{dict.kpi.overdueAmount}</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-rose-700 tabular-nums whitespace-nowrap">
            {formatSar(kpis.overdueAmount, locale)}
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-slate-600 tabular-nums">
            <span>
              {kpis.overdueCount} {locale === "ar" ? "فواتير" : "invoices"}
            </span>
            <span className="font-semibold text-rose-700">{kpis.overduePercentage}%</span>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
            <span>{dict.kpi.collectedThisMonth}</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums whitespace-nowrap">
            {formatSar(matchedCollected + unmatchedCollected, locale)}
          </div>
          <div className="mt-2 space-y-0.5 text-[11px] text-slate-600 tabular-nums">
            <div className="flex items-center justify-between gap-2">
              <span>{locale === "ar" ? "مطابق" : "Matched"}</span>
              <span className="font-semibold text-emerald-700 whitespace-nowrap">
                {formatSar(matchedCollected, locale)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>{locale === "ar" ? "معلق للمطابقة" : "Pending"}</span>
              <span className="font-semibold text-amber-700 whitespace-nowrap">
                {formatSar(unmatchedCollected, locale)}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span>{dict.kpi.expected30Days}</span>
            <CalendarClock className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900 tabular-nums whitespace-nowrap">
            {formatSar(kpis.expectedCollection30Days, locale)}
          </div>
          <div className="mt-2">
            <StatusBadge label={dict.common.estimateBadge} variant="warning" />
          </div>
        </div>
      </div>

      {/* Secondary Efficiency Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">{dict.kpi.dso}</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
              {kpis.dsoDays} {locale === "ar" ? "يوماً" : "days"}
            </div>
          </div>
          <Clock className="w-5 h-5 text-slate-400" />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">{dict.kpi.weightedDelay}</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
              {kpis.weightedAvgDaysOverdue} {locale === "ar" ? "يوماً" : "days"}
            </div>
          </div>
          <StatusBadge label={locale === "ar" ? "موزون بالمبلغ" : "Amount-weighted"} variant="primary" />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500">{dict.kpi.cei}</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums mt-0.5">
              {kpis.ceiPercentage !== null ? `${kpis.ceiPercentage}%` : "—"}
            </div>
          </div>
          <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
            {kpis.avgActualDaysToPay !== null
              ? locale === "ar"
                ? `متوسط السداد الفعلي: ${kpis.avgActualDaysToPay} يوماً`
                : `Avg pay: ${kpis.avgActualDaysToPay}d`
              : ""}
          </span>
        </div>
      </div>

      {/* Aging & Action Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-base text-slate-900">
                {locale === "ar" ? "توزيع أعمار الديون (Aging Buckets)" : "Receivables Aging Buckets"}
              </h2>
              <Link href="/invoices" className="text-xs font-medium text-teal-800 hover:underline">
                {locale === "ar" ? "عرض كل الفواتير" : "View all invoices"}
              </Link>
            </div>
            <div className="space-y-3">
              {buckets.map((b) => {
                const widthPct = Math.max(Math.round((b.value / maxBucket) * 100), b.value > 0 ? 4 : 0);
                return (
                  <div key={b.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{b.label}</span>
                      <span className="font-semibold text-slate-900 tabular-nums">
                        {formatSar(b.value, locale)}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${b.color}`} style={{ width: `${widthPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="font-bold text-base text-slate-900 mb-4">
              {locale === "ar" ? "أعلى الفواتير المتأخرة أولوية" : "Top Overdue Invoices"}
            </h2>
            {topOverdue.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                {locale === "ar" ? "لا توجد فواتير متأخرة حالياً." : "No overdue invoices right now."}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {topOverdue.map((inv) => (
                  <div key={inv.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{inv.customerName}</div>
                      <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                        <span className="tabular-nums">{inv.externalNumber}</span>
                        <span>·</span>
                        <span>{inv.sourceLabel}</span>
                      </div>
                    </div>
                    <div className="text-end">
                      <div className="text-sm font-bold text-rose-700 tabular-nums">
                        {formatSar(inv.balance, locale)}
                      </div>
                      <div className="text-xs text-rose-600 tabular-nums">
                        {locale === "ar" ? `متأخرة ${inv.daysOverdue} يوماً` : `${inv.daysOverdue}d overdue`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-base text-slate-900">
              {locale === "ar" ? "مهام المتابعة اليومية للمحصّل" : "Collector Action Queue"}
            </h2>
            <StatusBadge label={`${actionQueue.length} ${locale === "ar" ? "مهام" : "tasks"}`} variant="primary" />
          </div>

          <div className="space-y-3 flex-1">
            {actionQueue.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                {locale === "ar"
                  ? "لا توجد وعود دفع أو نزاعات مفتوحة تتطلب إجراءً اليوم."
                  : "No open promises or disputes requiring action today."}
              </p>
            ) : (
              actionQueue.map((task) => (
                <Link
                  key={task.id}
                  href={task.href}
                  className="block rounded-lg border border-slate-200 p-3.5 hover:border-teal-700/40 hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-medium text-slate-800">{task.title}</div>
                    <StatusBadge label={formatSar(task.amount, locale)} variant={task.variant} />
                  </div>
                </Link>
              ))
            )}

            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 text-xs text-slate-600 space-y-1.5 mt-4">
              <div className="font-semibold text-slate-800">
                {locale === "ar" ? "ضوابط الإرسال الثقافية مفعّلة" : "Cultural Send Window Active"}
              </div>
              <p>{snapshot.org.workingWindow}</p>
              <p className="tabular-nums">
                {locale === "ar"
                  ? `استهلاك واتساب الشهري: ${snapshot.usage.whatsappSent} / ${snapshot.usage.whatsappEffectiveLimit} رسالة`
                  : `Monthly WhatsApp Usage: ${snapshot.usage.whatsappSent} / ${snapshot.usage.whatsappEffectiveLimit} msgs`}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

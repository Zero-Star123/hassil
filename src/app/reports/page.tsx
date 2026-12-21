import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { loadWorkspace } from "@/lib/data/workspace-loader";
import { formatSar } from "@/lib/domain/calculations";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getServerLocale } from "@/lib/i18n/server-locale";

const REPORT_CATALOG = [
  { key: "aging", ar: "تقرير أعمار الديون (Aging)", en: "Aging Report", descAr: "الأرصدة حسب الفئات: جارية، 1–30، 31–60، 61–90، +90 يوماً.", descEn: "Open balances across Current, 1–30, 31–60, 61–90, 90+ days." },
  { key: "overdue", ar: "الفواتير المتأخرة", en: "Overdue Invoices", descAr: "قائمة العمل اليومية للمحصّل مصفاة بأيام التأخر والمبلغ.", descEn: "Daily collector queue sorted by days overdue and balance." },
  { key: "customers", ar: "العملاء المتأخرون وسلوك السداد", en: "Overdue Customers & Behavior", descAr: "بيانات العملاء وموافقة واتساب ووسم المخاطرة.", descEn: "Debtor list, WhatsApp opt-in status, and risk tags." },
  { key: "payments", ar: "تقرير الدفعات", en: "Payments Report", descAr: "الدفعات بالطريقة والتاريخ والتخصيص وحالة المطابقة.", descEn: "Payments by method, date, allocations, and match status." },
  { key: "reconciliation", ar: "المطابقة والفروقات", en: "Reconciliation & Variance", descAr: "مقارنة دفعات حصّل (Unmatched) مع الواردة من نظام المحاسبة.", descEn: "Compare HASSIL unmatched payments against accounting sync." },
  { key: "promises", ar: "الوعود التي لم تُنفّذ والنشطة", en: "Broken & Active Promises", descAr: "تتبع الوعود المنقوضة وعدد مرات إعادة الجدولة.", descEn: "Track broken promises and reschedule counts." },
  { key: "disputes", ar: "تحليل النزاعات", en: "Disputes Analysis", descAr: "الأسباب الأكثر تكراراً والمبالغ الموقوفة بسبب النزاعات.", descEn: "Dispute reason codes and paused collectible balances." },
  { key: "monthly_collection", ar: "التحصيل الشهري (CEI / DSO)", en: "Monthly Collection", descAr: "المحصّل مقابل المستحق مع اتجاه DSO وCEI.", descEn: "Collected vs invoiced per month with DSO and CEI snapshot." },
  { key: "collector_performance", ar: "أداء الموظفين (المحصّلين)", en: "Collector Performance", descAr: "الأرصدة المفتوحة والمتأخرة والفواتير المحصّلة لكل مسؤول.", descEn: "Open/overdue balances and paid counts per assignee." },
  { key: "cashflow_forecast", ar: "التدفقات النقدية المتوقعة (7–90 يوماً)", en: "Cashflow Forecast", descAr: "سيناريو أساسي ومتحفظ مبني على الوعود ومواعيد الاستحقاق.", descEn: "Base and conservative forecast from promises and due dates." },
  { key: "reminder_effectiveness", ar: "فعالية التذكيرات", en: "Reminder Effectiveness", descAr: "ملخص حالات إرسال التذكيرات لكل قناة.", descEn: "Summary of reminder job statuses by channel." },
  { key: "concentration", ar: "تركّز المديونية (أكبر 5 عملاء)", en: "Receivables Concentration", descAr: "قياس الاعتماد المفرط على عملاء محددين.", descEn: "Measure concentration exposure across top 5 debtors." },
  { key: "payment_behavior", ar: "سلوك السداد التاريخي", en: "Historical Payment Behavior", descAr: "تطور متوسط أيام السداد الفعلي وأقصى تأخر لكل عميل.", descEn: "Average actual days-to-pay and max overdue per customer." },
];

export default async function ReportsPage() {
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  const ws = await loadWorkspace();

  if (ws.state === "unauthenticated") redirect("/login?next=/reports");
  if (ws.state === "no_org") redirect("/onboarding");

  const { snapshot, userEmail, isSuperAdmin, userOrgs } = ws;

  return (
    <AppShell
      locale={locale}
      activeOrgId={snapshot.org.id}
      orgName={locale === "ar" ? snapshot.org.nameAr : snapshot.org.nameEn}
      planLabel={snapshot.org.planId.toUpperCase()}
      lastSyncAt={snapshot.lastSyncAt}
      userEmail={userEmail}
      isSuperAdmin={isSuperAdmin}
      userOrgs={userOrgs}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{dict.nav.reports}</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              {locale === "ar"
                ? "جميع التقارير الـ 13 متاحة للتصدير الحي بصيغة CSV (UTF-8 BOM متوافق مع Excel العربي)."
                : "All 13 reports are live UTF-8 BOM CSV exports safe for Arabic Excel."}
            </p>
          </div>
          {snapshot.invoices.length === 0 && (
            <Link
              href="/invoices"
              className="rounded-lg bg-[#0f3d3e] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f]"
            >
              {locale === "ar" ? "أضف فواتير لتعبئة التقارير" : "Add Invoices to Populate Reports"}
            </Link>
          )}
        </div>

        {/* Snapshot Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{dict.kpi.totalReceivables}</div>
            <div className="text-lg font-bold tabular-nums mt-1">{formatSar(snapshot.kpis.totalReceivables, locale)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{dict.kpi.overdueAmount}</div>
            <div className="text-lg font-bold text-rose-700 tabular-nums mt-1">{formatSar(snapshot.kpis.overdueAmount, locale)}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{dict.kpi.dso}</div>
            <div className="text-lg font-bold tabular-nums mt-1">{snapshot.kpis.dsoDays}d</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">{dict.kpi.expected30Days}</div>
            <div className="text-lg font-bold text-teal-800 tabular-nums mt-1">{formatSar(snapshot.kpis.expectedCollection30Days, locale)}</div>
          </div>
        </div>

        {/* 13 Reports Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {REPORT_CATALOG.map((r) => (
            <div
              key={r.en}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-bold text-sm text-slate-900">
                    {locale === "ar" ? r.ar : r.en}
                  </h2>
                  <StatusBadge
                    label={r.key ? (locale === "ar" ? "تصدير حي" : "Live CSV") : (locale === "ar" ? "المرحلة 2" : "Phase 2")}
                    variant={r.key ? "success" : "neutral"}
                  />
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {locale === "ar" ? r.descAr : r.descEn}
                </p>
              </div>

              {r.key ? (
                <a
                  href={`/api/export/${r.key}`}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0f3d3e] px-3 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{locale === "ar" ? "تنزيل CSV (UTF-8 BOM)" : "Download CSV"}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500"
                >
                  {locale === "ar" ? "يتطلب سجل 6–12 شهراً" : "Requires 6–12m history"}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}

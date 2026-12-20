import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert, Activity, Lock, Building2, Users, CalendarClock, Inbox, LogOut, ArrowRight } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { loadWorkspace, getTodayRiyadhIso } from "@/lib/data/workspace-loader";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { formatSar } from "@/lib/domain/calculations";
import { getServerLocale } from "@/lib/i18n/server-locale";

interface TenantRow {
  id: string;
  nameAr: string;
  city: string | null;
  crNumber: string | null;
  createdAt: string;
  planId: string;
  planName: string;
  status: string;
  billingCycle: string;
  endsAt: string | null;
  daysLeft: number | null;
  usersCount: number;
  invoicesCount: number;
  whatsappSent: number;
}

interface DemoRequestRow {
  id: string;
  fullName: string;
  companyName: string;
  email: string;
  phoneE164: string | null;
  accountingSystem: string;
  monthlyInvoicesBand: string;
  status: string;
  createdAt: string;
}

function computeDaysLeft(endsAtIso: string | null): number | null {
  if (!endsAtIso) return null;
  const endMs = new Date(endsAtIso).getTime();
  if (!Number.isFinite(endMs)) return null;
  return Math.ceil((endMs - Date.now()) / 86_400_000);
}

const STATUS_AR: Record<string, string> = {
  trialing: "تجربة مجانية",
  active: "نشط",
  past_due: "متأخر السداد",
  restricted: "مقيد",
  canceled: "ملغي",
};

export default async function AdminPage() {
  const locale = await getServerLocale();
  const ws = await loadWorkspace();

  if (ws.state === "unauthenticated") redirect("/login?next=/admin");
  if (!ws.isSuperAdmin) redirect("/");

  const userEmail = ws.userEmail;
  const periodYm =
    ws.state === "ready" ? ws.snapshot.todayIso.slice(0, 7) : getTodayRiyadhIso().slice(0, 7);

  const adminReady = isAdminClientConfigured();
  let orgsCount = 0;
  let activeOrgsCount = 0;
  let trialingOrgsCount = 0;
  let activeUsersCount = 0;
  let mrrSar = 0;
  let totalWhatsappSent = 0;
  let failingConnections = 0;
  let demoRequestsCount = 0;
  let tenantRows: TenantRow[] = [];
  let demoRows: DemoRequestRow[] = [];
  let loadError: string | null = null;

  if (adminReady) {
    try {
      const admin = createAdminClient();

      const [
        orgsRes,
        membersRes,
        subsRes,
        plansRes,
        usageRes,
        invRes,
        connsRes,
        demoCountRes,
        demoListRes,
      ] = await Promise.all([
        admin
          .from("organizations")
          .select("id, name_ar, city, cr_number, created_at")
          .order("created_at", { ascending: false })
          .limit(200),
        admin
          .from("org_memberships")
          .select("org_id, status")
          .eq("status", "active"),
        admin
          .from("subscriptions")
          .select("org_id, plan_id, billing_cycle, status, trial_ends_at, current_period_end"),
        admin
          .from("plans")
          .select("id, name_ar, name_en, price_monthly_sar, price_annual_sar"),
        admin
          .from("usage_counters")
          .select("org_id, whatsapp_sent")
          .eq("period_ym", periodYm),
        admin
          .from("invoices")
          .select("org_id")
          .is("deleted_at", null),
        admin
          .from("connections")
          .select("id", { count: "exact", head: true })
          .gt("consecutive_failures", 0),
        admin
          .from("demo_requests")
          .select("id", { count: "exact", head: true }),
        admin
          .from("demo_requests")
          .select("id, full_name, company_name, email, phone_e164, accounting_system, monthly_invoices_band, status, created_at")
          .order("created_at", { ascending: false })
          .limit(50),
      ]);

      const planMap = new Map((plansRes.data ?? []).map((p) => [p.id, p]));
      const subByOrg = new Map((subsRes.data ?? []).map((s) => [s.org_id, s]));

      const usersByOrg = new Map<string, number>();
      for (const m of membersRes.data ?? []) {
        usersByOrg.set(m.org_id, (usersByOrg.get(m.org_id) ?? 0) + 1);
      }

      const invoicesByOrg = new Map<string, number>();
      for (const inv of invRes.data ?? []) {
        invoicesByOrg.set(inv.org_id, (invoicesByOrg.get(inv.org_id) ?? 0) + 1);
      }

      const waByOrg = new Map<string, number>();
      for (const u of usageRes.data ?? []) {
        const sent = u.whatsapp_sent ?? 0;
        totalWhatsappSent += sent;
        waByOrg.set(u.org_id, (waByOrg.get(u.org_id) ?? 0) + sent);
      }

      for (const s of subsRes.data ?? []) {
        if (s.status === "active") {
          activeOrgsCount += 1;
          const plan = planMap.get(s.plan_id);
          if (plan) {
            mrrSar +=
              s.billing_cycle === "annual"
                ? Number(plan.price_annual_sar) / 12
                : Number(plan.price_monthly_sar);
          }
        } else if (s.status === "trialing") {
          trialingOrgsCount += 1;
        }
      }

      orgsCount = orgsRes.data?.length ?? 0;
      activeUsersCount = membersRes.data?.length ?? 0;
      failingConnections = connsRes.count ?? 0;
      demoRequestsCount = demoCountRes.count ?? 0;

      tenantRows = (orgsRes.data ?? []).map((org) => {
        const sub = subByOrg.get(org.id);
        const plan = sub ? planMap.get(sub.plan_id) : undefined;
        const endsAt =
          sub?.status === "trialing"
            ? (sub.trial_ends_at ?? sub.current_period_end ?? null)
            : (sub?.current_period_end ?? null);

        return {
          id: org.id,
          nameAr: org.name_ar,
          city: org.city,
          crNumber: org.cr_number,
          createdAt: org.created_at,
          planId: sub?.plan_id ?? "—",
          planName: plan ? (locale === "ar" ? plan.name_ar : plan.name_en) : (sub?.plan_id ?? "—"),
          status: sub?.status ?? "—",
          billingCycle: sub?.billing_cycle ?? "monthly",
          endsAt,
          daysLeft: computeDaysLeft(endsAt),
          usersCount: usersByOrg.get(org.id) ?? 0,
          invoicesCount: invoicesByOrg.get(org.id) ?? 0,
          whatsappSent: waByOrg.get(org.id) ?? 0,
        };
      });

      demoRows = (demoListRes.data ?? []).map((d) => ({
        id: d.id,
        fullName: d.full_name,
        companyName: d.company_name,
        email: d.email,
        phoneE164: d.phone_e164,
        accountingSystem: d.accounting_system,
        monthlyInvoicesBand: d.monthly_invoices_band,
        status: d.status,
        createdAt: d.created_at,
      }));
    } catch (err) {
      loadError = err instanceof Error ? err.message : "Failed to load platform metrics";
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      {/* Standalone Platform Owner Header (completely separated from tenant workspace) */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0f3d3e] text-white font-bold">
              ح
            </span>
            <div>
              <div className="font-bold text-sm text-slate-900 leading-tight">
                {locale === "ar" ? "حصّل — لوحة مالك المنصة" : "HASSIL — Platform Owner Console"}
              </div>
              <div className="text-[11px] text-slate-500">
                {locale === "ar" ? "منفصلة تماماً عن لوحات وإعدادات الشركات" : "Isolated from tenant dashboards"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {userEmail && (
              <span className="hidden sm:inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600">
                {userEmail}
              </span>
            )}
            <ThemeToggle compact />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>{locale === "ar" ? "الرئيسية" : "Workspace"}</span>
            </Link>
            <form action="/auth/signout" method="post">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{locale === "ar" ? "خروج" : "Sign Out"}</span>
              </button>
            </form>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {locale === "ar" ? "لوحة مالك منصة حصّل (Super Admin)" : "HASSIL Owner Console (Super Admin)"}
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              {locale === "ar"
                ? "إدارة جميع الشركات المسجّلة، حالة ومدة اشتراكاتها، الإيراد المتكرر (MRR)، وطلبات العرض التجريبي."
                : "Monitor all registered companies, subscription durations, MRR, and demo requests."}
            </p>
          </div>
          <StatusBadge label={locale === "ar" ? "خاصة بمالك المنصة فقط" : "Platform Owner Only"} variant="danger" />
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3 text-xs text-amber-950">
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>
            {locale === "ar"
              ? "حماية خصوصية العملاء (PDPL): تعرض هذه اللوحة بيانات الاشتراك والتشغيل فقط (اسم الشركة، الباقة، المدة، الأعداد) ولا تعرض فواتير أو مبالغ عملاء الشركات دون جلسة دعم بموافقة مالك الشركة عبر support_sessions."
              : "PDPL Guardrail: This console shows subscription and operational metadata only — never customer invoice contents without owner consent in support_sessions."}
          </span>
        </div>

        {!adminReady ? (
          <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-700 space-y-3">
            <h2 className="font-bold text-slate-900">
              {locale === "ar"
                ? "خطوة واحدة لتفعيل القراءة الشاملة لجميع الشركات: إضافة SUPABASE_SECRET_KEY"
                : "One step to unlock cross-tenant owner metrics: add SUPABASE_SECRET_KEY"}
            </h2>
            <ol className="list-decimal list-inside text-xs text-slate-600 space-y-1.5 leading-relaxed">
              <li>
                {locale === "ar"
                  ? "افتح لوحة Supabase لمشروع hassil-dev ثم ادخل إلى Project Settings ← API Keys."
                  : "Open Supabase Dashboard for hassil-dev → Project Settings → API Keys."}
              </li>
              <li>
                {locale === "ar"
                  ? "انسخ مفتاح Secret key (يبدأ بـ sb_secret_...) وضعه داخل ملف .env.local على جهازك بهذا الشكل: SUPABASE_SECRET_KEY=..."
                  : "Copy the Secret key (sb_secret_...) into your local .env.local as SUPABASE_SECRET_KEY=..."}
              </li>
              <li>
                {locale === "ar"
                  ? "أعد تشغيل السيرفر ثم حدّث هذه الصفحة — ستظهر جميع الشركات ومدة اشتراكاتها وطلبات العرض مباشرة."
                  : "Restart the server and refresh this page to see all registered companies and subscriptions live."}
              </li>
            </ol>
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            {loadError}
          </div>
        ) : (
          <>
            {/* Platform KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">
                  {locale === "ar" ? "MRR (الاشتراكات النشطة فقط)" : "Active MRR"}
                </div>
                <div className="text-2xl font-bold tabular-nums mt-1">{formatSar(mrrSar, locale)}</div>
                <div className="text-xs text-slate-400 mt-1">
                  {locale === "ar" ? "لا يشمل الحسابات التجريبية (شامل الضريبة 15%)" : "Excludes trialing orgs"}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>{locale === "ar" ? "الشركات المسجلة" : "Registered Companies"}</span>
                </div>
                <div className="text-2xl font-bold tabular-nums mt-1">{orgsCount}</div>
                <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                  <span className="text-emerald-700">
                    {activeOrgsCount} {locale === "ar" ? "نشطة" : "active"}
                  </span>
                  <span>·</span>
                  <span className="text-amber-700">
                    {trialingOrgsCount} {locale === "ar" ? "تجربة" : "trialing"}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3" /> {activeUsersCount}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">
                  {locale === "ar" ? "إجمالي رسائل واتساب هذا الشهر" : "Platform WA Sent (Month)"}
                </div>
                <div className="text-2xl font-bold tabular-nums mt-1">{totalWhatsappSent}</div>
                <div className="text-xs text-slate-400 mt-1 tabular-nums">
                  {formatSar(totalWhatsappSent * 0.0401, locale)} ({locale === "ar" ? "تقدير Utility" : "Utility est."})
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">{locale === "ar" ? "طلبات العرض التجريبي" : "Demo Requests"}</div>
                <div className="text-2xl font-bold tabular-nums mt-1">{demoRequestsCount}</div>
                <div className="text-xs text-slate-400 mt-1">public.demo_requests</div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">{locale === "ar" ? "موصلات متعثرة" : "Failing Connections"}</div>
                <div
                  className={`text-2xl font-bold tabular-nums mt-1 ${
                    failingConnections > 0 ? "text-rose-700" : "text-emerald-700"
                  }`}
                >
                  {failingConnections}
                </div>
                <div className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>consecutive_failures &gt; 0</span>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="text-xs text-slate-500">{locale === "ar" ? "قاعدة البيانات الحية" : "Live Database"}</div>
                <div className="text-sm font-bold text-emerald-700 mt-2 flex items-center gap-1.5">
                  <Activity className="w-4 h-4" />
                  <span>hassil-dev</span>
                </div>
                <div className="text-xs text-slate-400 mt-1">eu-central-1 · FORCE RLS</div>
              </div>
            </div>

            {/* Registered Companies & Subscription Duration Table */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-teal-800" />
                  <h2 className="font-bold text-base text-slate-900">
                    {locale === "ar"
                      ? `الشركات المسجلة ومدة اشتراكاتها (${tenantRows.length})`
                      : `Registered Companies & Subscriptions (${tenantRows.length})`}
                  </h2>
                </div>
              </div>

              {tenantRows.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  {locale === "ar" ? "لا توجد شركات مسجلة بعد." : "No registered companies yet."}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "الشركة" : "Company"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "المدينة" : "City"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "الباقة" : "Plan"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "الحالة" : "Status"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "الدورة" : "Cycle"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "تاريخ التسجيل" : "Joined"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "ينتهي في" : "Ends At"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "المتبقي" : "Days Left"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "المستخدمون / الفواتير" : "Users / Inv"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {tenantRows.map((row) => (
                        <tr key={row.id} className="hover:bg-teal-50/40">
                          <td className="px-3 py-3 font-semibold text-slate-900">
                            <div>{row.nameAr}</div>
                            {row.crNumber && (
                              <div className="text-[11px] font-normal text-slate-500 tabular-nums">
                                CR: {row.crNumber}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-slate-600">{row.city ?? "—"}</td>
                          <td className="px-3 py-3 text-slate-800">{row.planName}</td>
                          <td className="px-3 py-3">
                            <StatusBadge
                              label={locale === "ar" ? (STATUS_AR[row.status] ?? row.status) : row.status}
                              variant={
                                row.status === "active"
                                  ? "success"
                                  : row.status === "trialing"
                                    ? "warning"
                                    : row.status === "past_due" || row.status === "canceled"
                                      ? "danger"
                                      : "neutral"
                              }
                            />
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {row.billingCycle === "annual"
                              ? locale === "ar"
                                ? "سنوي"
                                : "Annual"
                              : locale === "ar"
                                ? "شهري"
                                : "Monthly"}
                          </td>
                          <td className="px-3 py-3 tabular-nums text-slate-600 whitespace-nowrap">
                            {row.createdAt.slice(0, 10)}
                          </td>
                          <td className="px-3 py-3 tabular-nums text-slate-700 whitespace-nowrap">
                            {row.endsAt ? row.endsAt.slice(0, 10) : "—"}
                          </td>
                          <td className="px-3 py-3 whitespace-nowrap">
                            {row.daysLeft === null ? (
                              "—"
                            ) : (
                              <StatusBadge
                                label={
                                  row.daysLeft < 0
                                    ? locale === "ar"
                                      ? "منتهي"
                                      : "Expired"
                                    : locale === "ar"
                                      ? `${row.daysLeft} يوم`
                                      : `${row.daysLeft}d`
                                }
                                variant={
                                  row.daysLeft < 0
                                    ? "danger"
                                    : row.daysLeft <= 7
                                      ? "warning"
                                      : "success"
                                }
                              />
                            )}
                          </td>
                          <td className="px-3 py-3 tabular-nums text-slate-700 whitespace-nowrap">
                            {row.usersCount} / {row.invoicesCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Demo Requests Table */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Inbox className="w-4 h-4 text-teal-800" />
                <h2 className="font-bold text-base text-slate-900">
                  {locale === "ar"
                    ? `طلبات العرض التجريبي (${demoRows.length})`
                    : `Demo Requests (${demoRows.length})`}
                </h2>
              </div>

              {demoRows.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  {locale === "ar" ? "لا توجد طلبات عرض تجريبي حتى الآن." : "No demo requests yet."}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "الشركة" : "Company"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "الاسم" : "Name"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "التواصل" : "Contact"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "نظام المحاسبة" : "System"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "حجم الفواتير" : "Volume"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "الحالة" : "Status"}</th>
                        <th className="px-3 py-2.5 text-start">{locale === "ar" ? "التاريخ" : "Date"}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {demoRows.map((d) => (
                        <tr key={d.id} className="hover:bg-teal-50/40">
                          <td className="px-3 py-3 font-semibold text-slate-900">{d.companyName}</td>
                          <td className="px-3 py-3 text-slate-700">{d.fullName}</td>
                          <td dir="ltr" className="px-3 py-3 text-slate-600">
                            <div>{d.email}</div>
                            {d.phoneE164 && <div className="text-[11px] tabular-nums">{d.phoneE164}</div>}
                          </td>
                          <td className="px-3 py-3 text-slate-600">{d.accountingSystem}</td>
                          <td className="px-3 py-3 text-slate-600">{d.monthlyInvoicesBand}</td>
                          <td className="px-3 py-3">
                            <StatusBadge label={d.status} variant="primary" />
                          </td>
                          <td className="px-3 py-3 tabular-nums text-slate-500 whitespace-nowrap">
                            {d.createdAt.slice(0, 10)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}

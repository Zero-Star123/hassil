import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck, RefreshCw, AlertTriangle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { WafeqConnectForm } from "@/components/WafeqConnectForm";
import { loadWorkspace } from "@/lib/data/workspace-loader";
import { getDictionary } from "@/lib/i18n/dictionaries";
import { getServerLocale } from "@/lib/i18n/server-locale";

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  const locale = await getServerLocale();
  const dict = getDictionary(locale);
  const ws = await loadWorkspace();

  if (ws.state === "unauthenticated") redirect("/login?next=/integrations");
  if (ws.state === "no_org") redirect("/onboarding");

  const params = await searchParams;
  const { snapshot, userEmail, isSuperAdmin, userOrgs } = ws;

  const connByConnector = new Map(snapshot.connections.map((c) => [c.connectorId, c]));
  const zohoConfigured = Boolean(process.env.ZOHO_SA_CLIENT_ID && process.env.ZOHO_SA_CLIENT_SECRET);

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
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{dict.nav.integrations}</h1>
          <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-teal-50 border border-teal-200 px-3 py-2 text-xs text-teal-900">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{dict.auth.noPasswordPolicy}</span>
          </div>
        </div>

        {params.connected && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
            {locale === "ar"
              ? `تم ربط الموصل (${params.connected}) بنجاح وتشفير مفاتيح OAuth بـ AES-256-GCM.`
              : `Connector (${params.connected}) linked successfully with AES-256-GCM encrypted OAuth tokens.`}
          </div>
        )}

        {params.error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{params.error}</span>
          </div>
        )}

        {/* Active Connections Summary */}
        {snapshot.connections.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
            <h2 className="font-bold text-sm text-slate-900">
              {locale === "ar" ? "الربط النشط لمنشأتك" : "Active Organization Connections"}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {snapshot.connections.map((conn) => (
                <div
                  key={conn.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-slate-900">{conn.displayName}</div>
                    <div className="text-slate-500 flex items-center gap-1.5 tabular-nums">
                      <RefreshCw className="w-3 h-3" />
                      <span>
                        {conn.lastSyncAt
                          ? conn.lastSyncAt.slice(0, 16).replace("T", " ")
                          : locale === "ar"
                            ? "لم تتم المزامنة بعد"
                            : "Never synced"}
                      </span>
                    </div>
                  </div>
                  <StatusBadge
                    label={conn.status}
                    variant={
                      conn.status === "connected"
                        ? "success"
                        : conn.consecutiveFailures > 0
                          ? "danger"
                          : "warning"
                    }
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Live Connector Catalog from public.connectors */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {snapshot.connectors.map((c) => {
            const activeConn = connByConnector.get(c.id);
            const authSummary = [
              c.supportsOAuth ? "OAuth 2.0" : null,
              c.supportsWebhooks ? "Webhooks" : null,
              c.supportsIncrementalSync ? "Incremental Sync" : null,
              c.rateLimitPerMin ? `${c.rateLimitPerMin} req/min` : null,
            ]
              .filter(Boolean)
              .join(" · ") || "UTF-8 BOM CSV + Dry-Run";

            return (
              <div
                key={c.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-bold text-sm text-slate-900">
                      {locale === "ar" ? c.nameAr : c.nameEn}
                    </h2>
                    <StatusBadge
                      label={
                        activeConn
                          ? locale === "ar"
                            ? "مرتبط"
                            : "Connected"
                          : c.availability === "available"
                            ? locale === "ar"
                              ? "متاح"
                              : "Available"
                            : c.availability === "on_request"
                              ? locale === "ar"
                                ? "عند الطلب"
                                : "On Request"
                              : locale === "ar"
                                ? "قريباً"
                                : "Coming Soon"
                      }
                      variant={
                        activeConn
                          ? "primary"
                          : c.availability === "available"
                            ? "success"
                            : "neutral"
                      }
                    />
                  </div>
                  <div dir="ltr" className="text-xs font-mono text-slate-500">
                    {authSummary}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {c.id === "csv"
                      ? locale === "ar"
                        ? "جاهز فوراً مع التحقق من البصمة المكررة ومعاينة Dry-Run قبل الحفظ."
                        : "Ready immediately with duplicate fingerprint check and Dry-Run preview."
                      : c.id === "zoho_sa"
                        ? locale === "ar"
                          ? zohoConfigured
                            ? "مفاتيح Zoho Books SA مهيأة؛ صلاحية قراءة فقط ومزامنة تزايدية."
                            : "جاهز برمجياً؛ ينتظر إضافة مفاتيح ZOHO_SA_CLIENT_ID / SECRET في بيئة التشغيل."
                          : zohoConfigured
                            ? "Zoho Books SA OAuth configured (read-only incremental sync)."
                            : "Adapter ready; awaiting ZOHO_SA_CLIENT_ID / SECRET environment variables."
                        : c.id === "wafeq"
                          ? locale === "ar"
                            ? "أدخل مفتاح API للقراءة فقط من حسابك في وافق؛ يُتحقق منه فوراً ويُشفّر بـ AES-256-GCM."
                            : "Enter a read-only Wafeq API key; verified live and stored with AES-256-GCM encryption."
                          : locale === "ar"
                            ? "مسجل في كتالوج الموصلات وسيُفعّل عبر طبقة المحولات دون تغيير قاعدة البيانات."
                            : "Registered in catalog; activates via connector adapter layer with zero schema changes."}
                  </p>
                </div>

                {c.id === "csv" ? (
                  <Link
                    href="/invoices"
                    className="inline-flex justify-center rounded-lg bg-[#0f3d3e] px-3 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f]"
                  >
                    {locale === "ar" ? "فتح مستورد CSV الآن" : "Open CSV Importer"}
                  </Link>
                ) : c.id === "wafeq" ? (
                  <WafeqConnectForm locale={locale} />
                ) : c.id === "zoho_sa" && zohoConfigured ? (
                  <a
                    href="/api/integrations/zoho_sa/connect"
                    className="inline-flex justify-center rounded-lg bg-[#0f3d3e] px-3 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f]"
                  >
                    {activeConn
                      ? locale === "ar"
                        ? "إعادة ربط Zoho SA"
                        : "Reconnect Zoho SA"
                      : locale === "ar"
                        ? "ربط Zoho Books SA عبر OAuth"
                        : "Connect Zoho Books SA"}
                  </a>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-500 disabled:opacity-75"
                  >
                    {c.id === "zoho_sa"
                      ? locale === "ar"
                        ? "بانتظار مفاتيح ZOHO_SA_*"
                        : "Awaiting ZOHO_SA_* Keys"
                      : c.availability === "available"
                        ? locale === "ar"
                          ? "يتطلب ربط مفتاح API"
                          : "Requires API Key Setup"
                        : locale === "ar"
                          ? "غير متاح حالياً"
                          : "Not Yet Available"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}

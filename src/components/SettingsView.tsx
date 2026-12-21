"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, UserPlus, History, Users, CreditCard } from "lucide-react";
import { type Locale } from "@/lib/i18n/dictionaries";
import type {
  AuditEntry,
  InvitationViewModel,
  MemberViewModel,
  PlanViewModel,
  UsageSummary,
  WorkspaceSnapshot,
} from "@/lib/data/types";
import { StatusBadge } from "./StatusBadge";
import { ApiKeysPanel } from "./ApiKeysPanel";

function UsageBar({
  label,
  used,
  limit,
}: {
  label: string;
  used: number;
  limit: number;
}) {
  const pct = limit > 0 ? Math.min(Math.round((used / limit) * 100), 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-slate-600">{label}</span>
        <span className="font-semibold tabular-nums text-slate-900">
          {used.toLocaleString("en-US")} / {limit.toLocaleString("en-US")}
        </span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className={`h-full rounded-full ${
            pct >= 90 ? "bg-rose-600" : pct >= 70 ? "bg-amber-500" : "bg-[#0f3d3e]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function SettingsView({
  locale,
  org,
  usage,
  plans,
  members,
  invitations,
  auditEvents,
}: {
  locale: Locale;
  org: WorkspaceSnapshot["org"];
  usage: UsageSummary;
  plans: PlanViewModel[];
  members: MemberViewModel[];
  invitations: InvitationViewModel[];
  auditEvents: AuditEntry[];
}) {
  const router = useRouter();
  const [annualBilling, setAnnualBilling] = useState(org.billingCycle === "annual");
  const [nameAr, setNameAr] = useState(org.nameAr);
  const [sendStart, setSendStart] = useState(org.sendWindowStart);
  const [sendEnd, setSendEnd] = useState(org.sendWindowEnd);
  const [tone, setTone] = useState<"friendly" | "formal" | "firm">(org.defaultTone);
  const [settingsMsg, setSettingsMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"finance_manager" | "collector" | "accountant" | "viewer">("collector");
  const [inviteResult, setInviteResult] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [pendingInvites, setPendingInvites] = useState(invitations);

  const [checkoutMsg, setCheckoutMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [checkingOutPlan, setCheckingOutPlan] = useState<string | null>(null);

  const currentPlan = plans.find((p) => p.id === org.planId);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsMsg(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nameAr, sendWindowStart: sendStart, sendWindowEnd: sendEnd, defaultTone: tone }),
    });
    const data = await res.json();
    setSettingsMsg(
      res.ok
        ? { type: "ok", text: locale === "ar" ? "تم تحديث إعدادات المنشأة بنجاح." : "Settings saved." }
        : { type: "error", text: data.error ?? "Failed to update settings" },
    );
    if (res.ok) router.refresh();
  }

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviteResult(null);
    const res = await fetch("/api/invitations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      setInviteResult({ type: "error", text: data.error ?? "Failed to create invitation" });
      return;
    }
    setInviteResult({ type: "ok", text: data.inviteUrl });
    if (data.invitation) {
      setPendingInvites((prev) => [
        {
          id: data.invitation.id,
          email: data.invitation.email,
          role: data.invitation.role,
          status: data.invitation.status,
          expiresAt: data.invitation.expires_at,
        },
        ...prev,
      ]);
    }
    setInviteEmail("");
    router.refresh();
  }

  async function startCheckout(planId: PlanViewModel["id"]) {
    setCheckoutMsg(null);
    setCheckingOutPlan(planId);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId,
          billingCycle: annualBilling ? "annual" : "monthly",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCheckoutMsg({ type: "error", text: data.error ?? "Checkout unavailable" });
        return;
      }
      if (data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
      }
    } finally {
      setCheckingOutPlan(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {locale === "ar" ? "الإعدادات والفريق والاشتراك" : "Settings, Team & Billing"}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {locale === "ar"
              ? "إدارة نوافذ الإرسال السعودية، صلاحيات الفريق، باقات الاشتراك (شاملة ضريبة 15%)، وسجل التدقيق."
              : "Saudi working windows, RBAC team invites, billing plans (incl. 15% VAT), and immutable audit log."}
          </p>
        </div>
        <StatusBadge
          label={`${org.planId.toUpperCase()} · ${org.subscriptionStatus}`}
          variant={org.subscriptionStatus === "active" ? "success" : "warning"}
        />
      </div>

      {/* Live Quota Usage Bars */}
      {currentPlan && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="font-bold text-sm text-slate-900">
            {locale === "ar" ? "استهلاك حدود باقتك الحالية" : "Current Plan Usage & Quotas"}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <UsageBar
              label={locale === "ar" ? "المستخدمون" : "Users"}
              used={usage.usersCount + usage.pendingInvitesCount}
              limit={currentPlan.maxUsers}
            />
            <UsageBar
              label={locale === "ar" ? "العملاء" : "Customers"}
              used={usage.customersCount}
              limit={currentPlan.maxCustomers}
            />
            <UsageBar
              label={locale === "ar" ? "فواتير الشهر" : "Invoices / mo"}
              used={usage.invoicesThisMonth}
              limit={currentPlan.maxInvoicesPerMonth}
            />
            <UsageBar
              label={locale === "ar" ? "التكاملات" : "Connections"}
              used={usage.connectionsCount}
              limit={currentPlan.maxConnections}
            />
            <UsageBar
              label={locale === "ar" ? "رسائل واتساب" : "WhatsApp Msgs"}
              used={usage.whatsappSent}
              limit={usage.whatsappEffectiveLimit}
            />
          </div>
        </div>
      )}

      {/* Cultural Settings & Team Invites */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={saveSettings} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="font-bold text-base text-slate-900">
            {locale === "ar" ? "إعدادات المنشأة ونافذة الإرسال السعودية" : "Organization & Send Window"}
          </h2>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {locale === "ar" ? "اسم المنشأة" : "Organization Name"}
            </label>
            <input
              type="text"
              required
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {locale === "ar" ? "بداية الإرسال" : "Start Time"}
              </label>
              <input
                type="time"
                value={sendStart}
                onChange={(e) => setSendStart(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {locale === "ar" ? "نهاية الإرسال" : "End Time"}
              </label>
              <input
                type="time"
                value={sendEnd}
                onChange={(e) => setSendEnd(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {locale === "ar" ? "لهجة الرسائل الافتراضية" : "Default Reminder Tone"}
            </label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as "friendly" | "formal" | "firm")}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="friendly">{locale === "ar" ? "ودّية" : "Friendly"}</option>
              <option value="formal">{locale === "ar" ? "رسمية" : "Formal"}</option>
              <option value="firm">{locale === "ar" ? "حازمة (دون تهديد)" : "Firm (Factual)"}</option>
            </select>
          </div>
          {settingsMsg && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                settingsMsg.type === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-teal-50 border-teal-200 text-teal-900"
              }`}
            >
              {settingsMsg.text}
            </div>
          )}
          <button
            type="submit"
            className="rounded-lg bg-[#0f3d3e] px-4 py-2 text-sm font-medium text-white hover:bg-[#0b2e2f] cursor-pointer"
          >
            {locale === "ar" ? "حفظ الإعدادات" : "Save Settings"}
          </button>
        </form>

        <form onSubmit={sendInvite} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-teal-800" />
            <h2 className="font-bold text-base text-slate-900">
              {locale === "ar" ? "دعوة عضو جديد (رابط لمرة واحدة 7 أيام)" : "Invite Team Member (7-day link)"}
            </h2>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {locale === "ar" ? "البريد الإلكتروني" : "Email"}
            </label>
            <input
              type="email"
              required
              dir="ltr"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="collector@company.sa"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {locale === "ar" ? "الدور الوظيفي (RBAC)" : "Role"}
            </label>
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as typeof inviteRole)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="finance_manager">{locale === "ar" ? "مدير مالي" : "Finance Manager"}</option>
              <option value="collector">{locale === "ar" ? "محصّل" : "Collector"}</option>
              <option value="accountant">{locale === "ar" ? "محاسب (قراءة وتصدير)" : "Accountant (Read/Export)"}</option>
              <option value="viewer">{locale === "ar" ? "عارض فقط" : "Viewer"}</option>
            </select>
          </div>
          {inviteResult && (
            <div
              dir={inviteResult.type === "ok" ? "ltr" : undefined}
              className={`rounded-lg border px-3 py-2 text-xs break-all ${
                inviteResult.type === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-slate-50 border-slate-200 font-mono"
              }`}
            >
              {inviteResult.text}
            </div>
          )}
          <button
            type="submit"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {locale === "ar" ? "توليد رابط الدعوة" : "Generate Invite Link"}
          </button>
        </form>
      </div>

      {/* Team Members & Pending Invitations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-teal-800" />
            <h2 className="font-bold text-sm text-slate-900">
              {locale === "ar" ? "أعضاء الفريق الحاليون" : "Active Team Members"}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "الاسم" : "Name"}</th>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "البريد" : "Email"}</th>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "الدور" : "Role"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2 font-medium text-slate-900">{m.fullName}</td>
                    <td dir="ltr" className="px-3 py-2 text-slate-600">{m.email}</td>
                    <td className="px-3 py-2"><StatusBadge label={m.role} variant="neutral" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
          <h2 className="font-bold text-sm text-slate-900">
            {locale === "ar" ? "الدعوات المعلقة" : "Pending Invitations"}
          </h2>
          {pendingInvites.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">
              {locale === "ar" ? "لا توجد دعوات معلقة." : "No pending invitations."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-start">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-start">{locale === "ar" ? "البريد" : "Email"}</th>
                    <th className="px-3 py-2 text-start">{locale === "ar" ? "الدور" : "Role"}</th>
                    <th className="px-3 py-2 text-start">{locale === "ar" ? "تنتهي" : "Expires"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingInvites.map((inv) => (
                    <tr key={inv.id}>
                      <td dir="ltr" className="px-3 py-2 text-slate-800">{inv.email}</td>
                      <td className="px-3 py-2"><StatusBadge label={inv.role} variant="warning" /></td>
                      <td className="px-3 py-2 tabular-nums text-slate-500">{inv.expiresAt.slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Live Pricing & Plans from public.plans */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-teal-800" />
              <span>{locale === "ar" ? "باقات الاشتراك (شاملة ضريبة 15%)" : "Subscription Plans (Incl. 15% VAT)"}</span>
            </h2>
            <p className="text-xs text-slate-500">
              {locale === "ar"
                ? "الاشتراك السنوي يوفر شهرين مجاناً · تُقرأ الأسعار والحدود مباشرة من قاعدة البيانات"
                : "Annual saves 2 months · Prices and limits loaded live from database"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setAnnualBilling((v) => !v)}
            className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 cursor-pointer"
          >
            {annualBilling
              ? locale === "ar"
                ? "عرض الأسعار السنوية (خصم شهرين)"
                : "Annual Billing (2m free)"
              : locale === "ar"
                ? "عرض الأسعار الشهرية"
                : "Monthly Billing"}
          </button>
        </div>

        {checkoutMsg && (
          <div
            className={`rounded-lg border px-4 py-2.5 text-xs ${
              checkoutMsg.type === "error"
                ? "bg-amber-50 border-amber-200 text-amber-950"
                : "bg-emerald-50 border-emerald-200 text-emerald-900"
            }`}
          >
            {checkoutMsg.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {plans.map((plan) => {
            const active = plan.id === org.planId;
            const price = annualBilling ? plan.priceAnnualSar : plan.priceMonthlySar;
            return (
              <div
                key={plan.id}
                className={`hassil-plan-card rounded-xl border p-4 flex flex-col justify-between space-y-4 ${
                  active ? "hassil-plan-selected" : "border-slate-200 bg-white"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900">
                      {locale === "ar" ? plan.nameAr : plan.nameEn}
                    </span>
                    {active && <StatusBadge label={locale === "ar" ? "باقتك" : "Current"} variant="primary" />}
                  </div>
                  <div>
                    <div className="text-2xl font-bold tabular-nums text-slate-900">
                      {price.toLocaleString("en-US")} {locale === "ar" ? "ر.س" : "SAR"}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {locale === "ar"
                        ? `${annualBilling ? "سنوياً" : "شهرياً"} · شامل الضريبة 15%`
                        : `${annualBilling ? "/year" : "/month"} · incl. 15% VAT`}
                    </div>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600">
                    <li className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      {plan.maxUsers} {locale === "ar" ? "مستخدمين" : "users"}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      {plan.maxInvoicesPerMonth.toLocaleString("en-US")} {locale === "ar" ? "فاتورة/شهر" : "invoices/mo"}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      {plan.includedWhatsappPerMonth.toLocaleString("en-US")} {locale === "ar" ? "رسالة واتساب خدمية" : "WA Utility msgs"}
                    </li>
                    <li className="flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      {plan.maxConnections} {locale === "ar" ? "تكاملات" : "connections"}
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={checkingOutPlan === plan.id || (active && org.subscriptionStatus === "active")}
                  onClick={() => startCheckout(plan.id)}
                  className={`w-full rounded-lg px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-60 ${
                    active && org.subscriptionStatus === "active"
                      ? "bg-slate-200 text-slate-600"
                      : "bg-[#0f3d3e] text-white hover:bg-[#0b2e2f]"
                  }`}
                >
                  {checkingOutPlan === plan.id
                    ? "..."
                    : active && org.subscriptionStatus === "active"
                      ? locale === "ar"
                        ? "الاشتراك الحالي"
                        : "Active Plan"
                      : locale === "ar"
                        ? "ترقية / سداد عبر Moyasar"
                        : "Upgrade via Moyasar"}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Business+ Tenant API Keys */}
      <ApiKeysPanel locale={locale} />

      {/* Audit Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-teal-800" />
          <h2 className="font-bold text-base text-slate-900">
            {locale === "ar" ? "سجل التدقيق غير القابل للتعديل (Audit Log)" : "Immutable Audit Log"}
          </h2>
        </div>
        {auditEvents.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            {locale === "ar" ? "لا توجد أحداث تدقيق بعد." : "No audit events yet."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "الحدث" : "Action"}</th>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "الكيان" : "Entity"}</th>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "الفاعل" : "Actor"}</th>
                  <th className="px-3 py-2 text-start">{locale === "ar" ? "الوقت" : "Time"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditEvents.map((a) => (
                  <tr key={a.id}>
                    <td dir="ltr" className="px-3 py-2 font-mono text-slate-800">{a.action}</td>
                    <td dir="ltr" className="px-3 py-2 font-mono text-slate-500">{a.entityType}</td>
                    <td className="px-3 py-2 text-slate-600">{a.actorType}</td>
                    <td className="px-3 py-2 tabular-nums text-slate-500">{a.createdAt.slice(0, 16).replace("T", " ")}</td>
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

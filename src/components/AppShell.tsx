"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FileText,
  Users,
  CreditCard,
  Handshake,
  MessageSquare,
  BarChart3,
  Plug,
  Settings,
  Menu,
  X,
  Globe,
  ShieldCheck,
  RefreshCw,
  LogOut,
  Plus,
} from "lucide-react";
import { getDictionary, type Locale } from "@/lib/i18n/dictionaries";
import type { UserOrgOption } from "@/lib/data/types";
import { ThemeToggle } from "./ThemeToggle";

interface AppShellProps {
  locale: Locale;
  activeOrgId: string;
  orgName: string;
  planLabel: string;
  lastSyncAt: string | null;
  userEmail: string | null;
  isSuperAdmin?: boolean;
  userOrgs?: UserOrgOption[];
  children: React.ReactNode;
}

export function AppShell({
  locale,
  activeOrgId,
  orgName,
  planLabel,
  lastSyncAt,
  userEmail,
  userOrgs = [],
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switchingLang, setSwitchingLang] = useState(false);
  const [switchingOrg, setSwitchingOrg] = useState(false);
  const dict = getDictionary(locale);

  const navItems = [
    { href: "/", label: dict.nav.dashboard, icon: LayoutDashboard },
    { href: "/invoices", label: dict.nav.invoices, icon: FileText },
    { href: "/customers", label: dict.nav.customers, icon: Users },
    { href: "/payments", label: dict.nav.payments, icon: CreditCard },
    { href: "/promises-disputes", label: dict.nav.promisesDisputes, icon: Handshake },
    { href: "/reminders", label: dict.nav.reminders, icon: MessageSquare },
    { href: "/reports", label: dict.nav.reports, icon: BarChart3 },
    { href: "/integrations", label: dict.nav.integrations, icon: Plug },
    { href: "/settings", label: dict.nav.settings, icon: Settings },
  ];

  async function toggleLocale() {
    setSwitchingLang(true);
    const nextLocale: Locale = locale === "ar" ? "en" : "ar";
    await fetch("/api/locale", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale: nextLocale }),
    });
    router.refresh();
    setSwitchingLang(false);
  }

  async function switchOrganization(nextOrgId: string) {
    if (nextOrgId === activeOrgId) return;
    setSwitchingOrg(true);
    const res = await fetch("/api/organizations/switch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orgId: nextOrgId }),
    });
    setSwitchingOrg(false);
    if (res.ok) {
      router.refresh();
    }
  }

  const syncLabel = lastSyncAt
    ? lastSyncAt.slice(0, 16).replace("T", " ")
    : locale === "ar"
      ? "لا توجد مزامنة بعد"
      : "No sync yet";

  return (
    <div className="min-h-screen flex bg-[#f8fafc] text-slate-900">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed inset-y-0 start-0 z-50 w-68 bg-[#0f3d3e] text-white flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen
            ? "translate-x-0"
            : locale === "ar"
              ? "translate-x-full lg:translate-x-0"
              : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/20 text-emerald-200 font-bold text-lg">
                ح
              </span>
              <div className="font-bold text-lg leading-tight tracking-tight">
                {dict.brand}{" "}
                <span className="text-xs font-normal text-emerald-200/80">{dict.brandEn}</span>
              </div>
            </div>
            <button
              type="button"
              className="lg:hidden p-1.5 rounded-md hover:bg-white/10"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Multi-Org Switcher (Accounting Firm Mode) */}
          {userOrgs.length > 1 ? (
            <div className="space-y-1.5">
              <select
                value={activeOrgId}
                disabled={switchingOrg}
                onChange={(e) => switchOrganization(e.target.value)}
                className="w-full rounded-lg bg-white/10 border border-white/20 px-2.5 py-1.5 text-xs text-white focus:outline-none"
              >
                {userOrgs.map((o) => (
                  <option key={o.orgId} value={o.orgId} className="text-slate-900">
                    {locale === "ar" ? o.nameAr : o.nameEn || o.nameAr}
                  </option>
                ))}
              </select>
              <Link
                href="/onboarding"
                className="inline-flex items-center gap-1 text-[11px] text-emerald-200 hover:text-white"
              >
                <Plus className="w-3 h-3" />
                <span>{locale === "ar" ? "إضافة منشأة جديدة" : "Add Organization"}</span>
              </Link>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-emerald-100/85 line-clamp-1">{orgName}</p>
              <Link
                href="/onboarding"
                title={locale === "ar" ? "إضافة منشأة" : "Add Organization"}
                className="p-1 rounded hover:bg-white/10 text-emerald-200"
              >
                <Plus className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-white/15 text-white shadow-sm"
                    : "text-emerald-100/80 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3 text-xs">
          <div className="rounded-lg bg-white/10 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-emerald-100">
              <span>{locale === "ar" ? "الباقة الحالية" : "Current Plan"}</span>
              <span className="font-semibold text-white">{planLabel}</span>
            </div>
            <div className="flex items-center gap-1.5 text-emerald-200/80">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>{locale === "ar" ? "قراءة فقط — آمن لـ PDPL" : "Read-only · PDPL Ready"}</span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-emerald-200/80 px-1">
            <Link href="/welcome" className="hover:text-white hover:underline">
              {locale === "ar" ? "الموقع التعريفي" : "Marketing Site"}
            </Link>
            <Link href="/policies" className="hover:text-white hover:underline">
              {locale === "ar" ? "السياسات" : "Policies"}
            </Link>
          </div>

          <form action="/auth/signout" method="post">
            <button
              type="submit"
              className="flex items-center justify-center gap-2 w-full rounded-lg border border-white/20 px-3 py-2 text-emerald-50 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{userEmail ? `${dict.nav.signOut}` : dict.nav.signOut}</span>
            </button>
          </form>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-600">
              <RefreshCw className="w-3.5 h-3.5 text-teal-700" />
              <span>
                {dict.common.lastSync}:{" "}
                <strong className="font-medium text-slate-800 tabular-nums">{syncLabel}</strong>
              </span>
            </div>

            {userEmail && (
              <span className="hidden sm:inline-flex items-center rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs text-slate-600">
                {userEmail}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={toggleLocale}
              disabled={switchingLang}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-teal-800" />
              <span>{dict.common.switchLang}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}

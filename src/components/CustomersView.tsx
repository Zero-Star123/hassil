"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, X } from "lucide-react";
import { formatSar } from "@/lib/domain/calculations";
import { getDictionary, type Locale } from "@/lib/i18n/dictionaries";
import type { CustomerViewModel, InvoiceViewModel } from "@/lib/data/types";
import { StatusBadge } from "./StatusBadge";

export function CustomersView({
  locale,
  initialCustomers,
  invoices,
}: {
  locale: Locale;
  initialCustomers: CustomerViewModel[];
  invoices: InvoiceViewModel[];
}) {
  const dict = getDictionary(locale);
  const router = useRouter();
  const [customers, setCustomers] = useState(initialCustomers);
  const [query, setQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [legalName, setLegalName] = useState("");
  const [taxNumber, setTaxNumber] = useState("");
  const [riskTag, setRiskTag] = useState<CustomerViewModel["riskTag"]>("normal");
  const [contactName, setContactName] = useState("");
  const [phoneRaw, setPhoneRaw] = useState("");
  const [email, setEmail] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState<CustomerViewModel["whatsappOptIn"]>("not_requested");
  const [doNotAutoContact, setDoNotAutoContact] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.legalName.toLowerCase().includes(q) ||
        c.taxNumber.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q),
    );
  }, [customers, query]);

  async function handleAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          legalName,
          taxNumber: taxNumber || null,
          riskTag,
          contactName,
          phoneRaw: phoneRaw || null,
          email: email || null,
          whatsappOptIn,
          doNotAutoContact,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? (locale === "ar" ? "تعذر إضافة العميل" : "Failed to create customer"));
        return;
      }

      setCustomers((prev) => [
        {
          id: data.customer.id,
          legalName,
          taxNumber: taxNumber || "—",
          crNumber: null,
          riskTag,
          defaultTermsDays: 30,
          contactId: data.contact?.id ?? null,
          contactName,
          contactRole: "accounting",
          phoneE164: (data.contact?.phone_e164 ?? phoneRaw) || "—",
          email: email || "—",
          whatsappOptIn,
          doNotAutoContact,
        },
        ...prev,
      ]);

      setShowAdd(false);
      setLegalName("");
      setTaxNumber("");
      setContactName("");
      setPhoneRaw("");
      setEmail("");
      setDoNotAutoContact(false);
      router.refresh();
    } catch {
      setErrorMsg(locale === "ar" ? "تعذر الاتصال بالخادم" : "Network error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{dict.nav.customers}</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {locale === "ar"
              ? "ملف المدينين، جهات الاتصال متعددة الأدوار، وحالة موافقة واتساب (Opt-in)"
              : "Debtor profiles, multi-role contacts, and WhatsApp Opt-in compliance status"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setErrorMsg(null);
            setShowAdd(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f3d3e] px-4 py-2 text-sm font-medium text-white hover:bg-[#0b2e2f] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{locale === "ar" ? "إضافة عميل جديد" : "Add Customer"}</span>
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute top-2.5 start-3" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={locale === "ar" ? "بحث باسم العميل أو الرقم الضريبي..." : "Search name or VAT..."}
          className="w-full rounded-lg border border-slate-200 bg-white py-2 ps-9 pe-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
        />
      </div>

      {/* Cards Grid or Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-slate-800">
            {locale === "ar" ? "لا يوجد عملاء مسجلون بعد" : "No customers yet"}
          </p>
          <p className="text-xs text-slate-500">
            {locale === "ar"
              ? "أضف أول عميل مدين أو استورد ملف فواتير CSV لإنشاء العملاء تلقائياً."
              : "Add your first debtor customer or import a CSV file to create customers automatically."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((cust) => {
            const custInvoices = invoices.filter((i) => i.customerId === cust.id);
            const openBal = custInvoices
              .filter((i) => i.status === "open" || i.status === "partially_paid")
              .reduce((sum, i) => sum + i.balance, 0);
            const overdueBal = custInvoices
              .filter((i) => i.daysOverdue > 0)
              .reduce((sum, i) => sum + i.balance, 0);

            return (
              <div
                key={cust.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-bold text-base text-slate-900">{cust.legalName}</h2>
                    <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                      {locale === "ar" ? `الرقم الضريبي: ${cust.taxNumber}` : `VAT: ${cust.taxNumber}`}
                    </div>
                  </div>
                  <StatusBadge
                    label={cust.riskTag.toUpperCase()}
                    variant={
                      cust.riskTag === "high"
                        ? "danger"
                        : cust.riskTag === "vip"
                          ? "primary"
                          : "neutral"
                    }
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3 text-xs">
                  <div>
                    <div className="text-slate-500">{dict.kpi.totalReceivables}</div>
                    <div className="font-bold text-slate-900 tabular-nums mt-0.5 whitespace-nowrap">
                      {formatSar(openBal, locale)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">{dict.kpi.overdueAmount}</div>
                    <div className="font-bold text-rose-700 tabular-nums mt-0.5 whitespace-nowrap">
                      {formatSar(overdueBal, locale)}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>{locale === "ar" ? "جهة الاتصال:" : "Primary Contact:"}</span>
                    <span className="font-medium text-slate-900">{cust.contactName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{locale === "ar" ? "الجوال (E.164):" : "Phone (E.164):"}</span>
                    <span dir="ltr" className="font-mono text-slate-900">{cust.phoneE164}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <StatusBadge
                    label={
                      cust.whatsappOptIn === "opted_in"
                        ? locale === "ar"
                          ? "موافق على واتساب (Opt-in)"
                          : "WhatsApp Opt-in"
                        : cust.whatsappOptIn === "opted_out"
                          ? locale === "ar"
                            ? "رفض واتساب (Opt-out)"
                            : "WhatsApp Opt-out"
                          : locale === "ar"
                            ? "لم تُطلب الموافقة"
                            : "Opt-in Not Requested"
                    }
                    variant={
                      cust.whatsappOptIn === "opted_in"
                        ? "success"
                        : cust.whatsappOptIn === "opted_out"
                          ? "danger"
                          : "warning"
                    }
                  />
                  {cust.doNotAutoContact && (
                    <StatusBadge
                      label={locale === "ar" ? "ممنوع التواصل الآلي (VIP)" : "Do Not Auto-Contact"}
                      variant="dispute"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Customer Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleAddCustomer}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-bold text-base text-slate-900">
                {locale === "ar" ? "إضافة عميل (مدين) جديد" : "Add New Customer"}
              </h3>
              <button type="button" onClick={() => setShowAdd(false)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {locale === "ar" ? "الاسم القانوني *" : "Legal Name *"}
                </label>
                <input
                  type="text"
                  required
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {locale === "ar" ? "الرقم الضريبي" : "VAT Number"}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={taxNumber}
                    onChange={(e) => setTaxNumber(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {locale === "ar" ? "تصنيف المخاطرة" : "Risk Tag"}
                  </label>
                  <select
                    value={riskTag}
                    onChange={(e) => setRiskTag(e.target.value as CustomerViewModel["riskTag"])}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="low">Low</option>
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="vip">VIP</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {locale === "ar" ? "اسم جهة الاتصال *" : "Contact Name *"}
                </label>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {locale === "ar" ? "الجوال (05XXXXXXXX)" : "Saudi Mobile"}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={phoneRaw}
                    onChange={(e) => setPhoneRaw(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    {locale === "ar" ? "البريد الإلكتروني" : "Email"}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  {locale === "ar" ? "حالة موافقة واتساب (Opt-in)" : "WhatsApp Opt-in"}
                </label>
                <select
                  value={whatsappOptIn}
                  onChange={(e) => setWhatsappOptIn(e.target.value as CustomerViewModel["whatsappOptIn"])}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="not_requested">{locale === "ar" ? "لم تُطلب" : "Not Requested"}</option>
                  <option value="opted_in">{locale === "ar" ? "تمت الموافقة (Opt-in)" : "Opted In"}</option>
                  <option value="opted_out">{locale === "ar" ? "مرفوضة (Opt-out)" : "Opted Out"}</option>
                </select>
              </div>

              <label className="flex items-center gap-2 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={doNotAutoContact}
                  onChange={(e) => setDoNotAutoContact(e.target.checked)}
                />
                <span>{locale === "ar" ? "عدم التواصل الآلي (لعملاء VIP)" : "Do Not Auto-Contact (VIP)"}</span>
              </label>

              {errorMsg && (
                <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-rose-700">
                  {errorMsg}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium cursor-pointer"
              >
                {dict.common.cancel}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#0f3d3e] px-4 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
              >
                {saving ? "..." : dict.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

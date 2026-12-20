"use client";

import React, { useState } from "react";
import { Calculator, CheckCircle2 } from "lucide-react";

export function DemoAndCalculatorView() {
  const [monthlyCreditSales, setMonthlyCreditSales] = useState(300_000);
  const [dsoReductionDays, setDsoReductionDays] = useState(12);

  const dailySales = monthlyCreditSales / 30;
  const freedCash = Math.round(dailySales * dsoReductionDays);

  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneRaw, setPhoneRaw] = useState("");
  const [accountingSystem, setAccountingSystem] = useState("Zoho Books SA");
  const [monthlyInvoicesBand, setMonthlyInvoicesBand] = useState("50-200");
  const [pdplConsent, setPdplConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submitDemo(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setResult(null);
    const res = await fetch("/api/demo-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName,
        companyName,
        email,
        phoneRaw,
        accountingSystem,
        monthlyInvoicesBand,
        monthlyCreditSalesSar: String(monthlyCreditSales),
        pdplConsent,
      }),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setResult({ ok: false, text: data.error ?? "تعذر إرسال الطلب" });
    } else {
      setResult({
        ok: true,
        text: "تم استلام طلب العرض بنجاح وحفظه بأمان. سنتواصل معك خلال يوم عمل واحد.",
      });
      setFullName("");
      setCompanyName("");
      setEmail("");
      setPhoneRaw("");
      setPdplConsent(false);
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Interactive DSO Calculator */}
      <div className="lg:col-span-5 rounded-2xl border border-teal-200 bg-white p-6 shadow-xs space-y-5 h-fit">
        <div className="flex items-center gap-2 text-[#0f3d3e] font-bold text-lg">
          <Calculator className="w-5 h-5" />
          <h2>حاسبة النقد المحرّر (تقدير توضيحي)</h2>
        </div>

        <div className="space-y-4 text-sm">
          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium text-slate-700">المبيعات الآجلة الشهرية</label>
              <span className="font-bold tabular-nums text-[#0f3d3e]">
                {monthlyCreditSales.toLocaleString("en-US")} ر.س
              </span>
            </div>
            <input
              type="range"
              min={50_000}
              max={2_000_000}
              step={25_000}
              value={monthlyCreditSales}
              onChange={(e) => setMonthlyCreditSales(Number(e.target.value))}
              className="w-full accent-[#0f3d3e]"
            />
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <label className="font-medium text-slate-700">تقليص أيام التأخر (DSO)</label>
              <span className="font-bold tabular-nums text-[#0f3d3e]">{dsoReductionDays} يوماً</span>
            </div>
            <input
              type="range"
              min={3}
              max={30}
              step={1}
              value={dsoReductionDays}
              onChange={(e) => setDsoReductionDays(Number(e.target.value))}
              className="w-full accent-[#0f3d3e]"
            />
          </div>
        </div>

        <div className="rounded-xl bg-[#0f3d3e] text-white p-5 space-y-1 text-center">
          <div className="text-xs text-emerald-100">السيولة النقدية المتوقع تحريرها في رأس المال العامل</div>
          <div className="text-3xl font-bold tabular-nums">
            {freedCash.toLocaleString("en-US")} ر.س
          </div>
          <div className="text-[11px] text-emerald-200/80 pt-1">
            معادلة توضيحية: (المبيعات الشهرية ÷ 30) × عدد أيام التقليص — تقدير وليس ضماناً.
          </div>
        </div>
      </div>

      {/* Lead Qualification Demo Form */}
      <form
        onSubmit={submitDemo}
        className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4"
      >
        <div>
          <h2 className="text-xl font-bold text-slate-900">اطلب عرضاً توضيحياً مخصصاً (15 دقيقة)</h2>
          <p className="text-xs text-slate-500 mt-1">
            سنُريك كيف يربط حصّل فواتيرك الحالية دون تغيير نظامك المحاسبي.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">الاسم الكامل *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">اسم الشركة *</label>
            <input
              type="text"
              required
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">البريد الرسمي *</label>
            <input
              type="email"
              required
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">الجوال السعودي *</label>
            <input
              type="text"
              required
              dir="ltr"
              value={phoneRaw}
              onChange={(e) => setPhoneRaw(e.target.value)}
              placeholder="05XXXXXXXX"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">النظام المحاسبي المستخدم</label>
            <select
              value={accountingSystem}
              onChange={(e) => setAccountingSystem(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option>Zoho Books SA</option>
              <option>Wafeq</option>
              <option>Qoyod</option>
              <option>Daftra</option>
              <option>Excel / CSV</option>
              <option>مكتب محاسبة (متعدد الأنظمة)</option>
              <option>نظام آخر / ERP داخلي</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">عدد الفواتير الآجلة شهرياً</label>
            <select
              value={monthlyInvoicesBand}
              onChange={(e) => setMonthlyInvoicesBand(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="under-30">أقل من 30 فاتورة</option>
              <option value="30-50">30 – 50 فاتورة</option>
              <option value="50-200">50 – 200 فاتورة</option>
              <option value="200-500">200 – 500 فاتورة</option>
              <option value="500+">أكثر من 500 فاتورة</option>
            </select>
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer pt-1">
          <input
            type="checkbox"
            required
            checked={pdplConsent}
            onChange={(e) => setPdplConsent(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            أوافق على التواصل معي بخصوص طلب العرض التجريبي وفق سياسة الخصوصية وحماية البيانات الشخصية (PDPL).
          </span>
        </label>

        {result && (
          <div
            className={`rounded-lg border px-4 py-3 text-xs flex items-center gap-2 ${
              result.ok
                ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                : "bg-rose-50 border-rose-200 text-rose-800"
            }`}
          >
            {result.ok && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{result.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-[#0f3d3e] py-3 text-sm font-semibold text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
        >
          {loading ? "جاري الإرسال..." : "إرسال طلب العرض التوضيحي"}
        </button>
      </form>
    </div>
  );
}

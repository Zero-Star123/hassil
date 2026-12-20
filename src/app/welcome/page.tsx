import React from "react";
import Link from "next/link";
import { ShieldCheck, ArrowLeft, Layers, Handshake, Building2, CheckCircle2 } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";

const SECTORS = [
  { title: "المقاولات والصيانة والتشغيل", desc: "متابعة المستخلصات، الدفعات المرحلية، وأوامر الشراء المعلقة لدى عملاء الشركات." },
  { title: "التوريد والتوزيع (B2B)", desc: "ضبط حدود الائتمان، توزيع الدفعات المجمعة (FIFO)، وتقليل الديون المتأخرة." },
  { title: "اللوجستيات والنقل", desc: "إدارة مئات الفواتير الشهرية بأتمتة تذكيرات واتساب الخدمية المنضبطة." },
  { title: "وكالات التسويق والبرمجة", desc: "متابعة هادئة تحافظ على علاقتك بكبار العملاء مع خيار عدم التواصل الآلي (VIP)." },
  { title: "مكاتب المحاسبة والمراجعة", desc: "لوحة تحصيل موحدة لعشرات العملاء فوق أنظمة محاسبة مختلفة." },
];

export default function WelcomePage() {
  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <PublicHeader />

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-14 text-center space-y-6">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3.5 py-1 text-xs font-semibold text-teal-900">
          <ShieldCheck className="w-3.5 h-3.5" />
          قراءة فقط · لا يطلب كلمة مرور نظامك المحاسبي · متوافق مع مبادئ PDPL
        </span>

        <h1 className="text-3xl sm:text-5xl font-bold leading-tight text-slate-900 max-w-3xl mx-auto">
          لا تغيّر نظامك المحاسبي.{" "}
          <span className="text-[#0f3d3e]">حصّل</span> يتولى متابعة الفواتير والمستحقات.
        </h1>

        <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto leading-relaxed">
          طبقة تحصيل سعودية محايدة تجمع فواتيرك الآجلة من زوهو، وافق، أو Excel في لوحة واحدة — وتدير
          وعود الدفع، النزاعات الجزئية، وتذكيرات واتساب الخدمية دون المساس بفواتيرك الأصلية أو زاتكا.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/signup"
            className="inline-flex items-center gap-2 rounded-xl bg-[#0f3d3e] px-6 py-3 text-sm font-semibold text-white hover:bg-[#0b2e2f]"
          >
            <span>ابدأ تجربة 14 يوماً مجاناً</span>
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <Link
            href="/demo"
            className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            احسب النقد المحرّر / احجز عرضاً
          </Link>
          <Link
            href="/"
            className="rounded-xl bg-emerald-50 border border-emerald-200 px-5 py-3 text-sm font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            معاينة لوحة التحكم الحية
          </Link>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <h2 className="text-2xl font-bold text-center text-slate-900 mb-8">كيف يعمل حصّل في 3 خطوات</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            {
              icon: Layers,
              title: "1. اربط مصادر فواتيرك بأمان",
              desc: "عبر OAuth رسمي (Zoho SA / Wafeq) أو ملف CSV/Excel بترميز عربي UTF-8 BOM، مع منع التكرار.",
            },
            {
              icon: Handshake,
              title: "2. اكشف أين تعلقت كل فاتورة",
              desc: "سجّل وعود الدفع (مع حد لإعادة الجدولة) والنزاعات الجزئية ودفعات المتابعة المعلقة للمطابقة.",
            },
            {
              icon: CheckCircle2,
              title: "3. ذكّر بانضباط وحرّر السيولة",
              desc: "تشغيل تجريبي Dry-run أولاً، ثم تذكيرات واتساب خدمية (≈ 0.04 ر.س) تتوقف تلقائياً فور السداد.",
            },
          ].map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.title} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3 shadow-xs">
                <div className="h-10 w-10 rounded-xl bg-teal-50 text-teal-900 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-base text-slate-900">{step.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{step.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sectors */}
      <section id="sectors" className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <h2 className="text-2xl font-bold text-center text-slate-900 mb-8">مصمم لقطاعات البيع الآجل في السعودية</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SECTORS.map((s) => (
            <div key={s.title} className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <div className="flex items-center gap-2 font-bold text-sm text-[#0f3d3e]">
                <Building2 className="w-4 h-4 shrink-0" />
                <span>{s.title}</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Security Trust Footer */}
      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <div>© 2026 حصّل (HASSIL) — إدارة المستحقات والتحصيل للشركات السعودية</div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/pricing" className="hover:text-[#0f3d3e]">الأسعار</Link>
            <Link href="/demo" className="hover:text-[#0f3d3e]">طلب عرض</Link>
            <Link href="/policies#privacy" className="hover:text-[#0f3d3e]">الخصوصية (PDPL)</Link>
            <Link href="/policies#terms" className="hover:text-[#0f3d3e]">الشروط والأحكام</Link>
            <Link href="/policies#refund" className="hover:text-[#0f3d3e]">الإلغاء والاسترداد</Link>
            <Link href="/policies#security" className="hover:text-[#0f3d3e]">الأمان</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

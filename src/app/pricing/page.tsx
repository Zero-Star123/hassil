import React from "react";
import { PublicHeader } from "@/components/PublicHeader";
import { PricingPlansGrid } from "@/components/PricingPlansGrid";

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <PublicHeader />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold text-slate-900">باقات واضحة تناسب حجم مبيعاتك الآجلة</h1>
          <p className="text-sm text-slate-600">
            الأسعار بالريال السعودي شاملة ضريبة القيمة المضافة (15%) · الاشتراك السنوي يمنحك شهرين مجاناً · تجربة 14 يوماً دون بطاقة.
          </p>
        </div>

        <PricingPlansGrid />

        <div className="rounded-xl border border-slate-200 bg-white p-5 text-xs text-slate-600 space-y-1.5 leading-relaxed">
          <div className="font-bold text-slate-900">ملاحظات تسعيرية وسياسات فوترة:</div>
          <p>• حزم رسائل واتساب الخدمية الإضافية: 500 رسالة بـ 49 ر.س أو 2,000 رسالة بـ 169 ر.س (شاملة الضريبة 15%).</p>
          <p>• فترة سماح 7 أيام عند تعثر تجديد الاشتراك، مع بقاء حق تصدير البيانات متاحاً 30 يوماً بعد الإلغاء.</p>
          <p>• وسيلة الدفع: مدى، Apple Pay، Visa، Mastercard عبر بوابات دفع سعودية مرخصة (Moyasar / Tap).</p>
        </div>
      </main>
    </div>
  );
}

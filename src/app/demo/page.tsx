import React from "react";
import { DemoAndCalculatorView } from "@/components/DemoAndCalculatorView";
import { PublicHeader } from "@/components/PublicHeader";

export default function DemoPage() {
  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900">
      <PublicHeader />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">حاسبة السيولة المحرّرة وطلب العرض التجريبي</h1>
          <p className="text-sm text-slate-600 mt-1">
            قدّر أثر تسريع التحصيل على رأس المال العامل لشركتك ثم احجز جلسة عرض مباشر.
          </p>
        </div>
        <DemoAndCalculatorView />
      </main>
    </div>
  );
}

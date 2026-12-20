"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Sparkles } from "lucide-react";

interface PublicPlanItem {
  id: "starter" | "growth" | "business" | "enterprise";
  name: string;
  monthly: string;
  annual: string;
  features: string[];
  popular?: boolean;
}

const PLANS: PublicPlanItem[] = [
  {
    id: "starter",
    name: "Starter (البداية)",
    monthly: "149",
    annual: "1,490",
    features: [
      "2 مستخدمين · 250 فاتورة/شهر",
      "استيراد CSV + موصل واحد",
      "100 رسالة واتساب خدمية/شهر",
      "التشغيل التجريبي Dry-run",
    ],
  },
  {
    id: "growth",
    name: "Growth (النمو)",
    monthly: "299",
    annual: "2,990",
    features: [
      "5 مستخدمين · 1,500 فاتورة/شهر",
      "موصلان متزامنان",
      "400 رسالة واتساب خدمية/شهر",
      "وعود الدفع + كافة التقارير القياسية",
    ],
    popular: true,
  },
  {
    id: "business",
    name: "Business (الأعمال)",
    monthly: "599",
    annual: "5,990",
    features: [
      "15 مستخدماً · 5,000 فاتورة/شهر",
      "5 موصلات + مفتاح API",
      "1,000 رسالة واتساب (برقم المنشأة)",
      "النزاعات الجزئية + التقارير الـ 13 المجدولة",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise / مكاتب المحاسبة",
    monthly: "1,299+",
    annual: "عقد سنوي",
    features: [
      "وضع مكاتب المحاسبة متعدد العملاء",
      "صلاحيات متقدمة وحدود مخصصة",
      "باقات واتساب حجمية",
      "مدير حساب واتفاقية مستوى خدمة SLA",
    ],
  },
];

export function PricingPlansGrid() {
  const [selectedId, setSelectedId] = useState<PublicPlanItem["id"]>("growth");
  const [billing, setBilling] = useState<"monthly" | "annual">("monthly");

  return (
    <div className="space-y-8">
      {/* Billing Cycle Toggle */}
      <div className="flex justify-center">
        <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setBilling("monthly")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              billing === "monthly"
                ? "bg-[#0f3d3e] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            شهري
          </button>
          <button
            type="button"
            onClick={() => setBilling("annual")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              billing === "annual"
                ? "bg-[#0f3d3e] text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            سنوي (شهرين مجاناً)
          </button>
        </div>
      </div>

      {/* Glowing Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {PLANS.map((p) => {
          const isSelected = selectedId === p.id;
          return (
            <div
              key={p.id}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              onClick={() => setSelectedId(p.id)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedId(p.id);
                }
              }}
              className={`hassil-plan-card rounded-2xl border p-6 flex flex-col justify-between space-y-6 bg-white cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                isSelected ? "hassil-plan-selected" : "border-slate-200"
              }`}
            >
              <div className="relative z-10 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold text-base text-slate-900">{p.name}</h2>
                  {p.popular && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-semibold text-teal-900">
                      <Sparkles className="w-3 h-3" />
                      الأنسب
                    </span>
                  )}
                </div>

                <div>
                  <div className="text-3xl font-bold tabular-nums text-[#0f3d3e]">
                    {billing === "annual" ? (
                      p.annual === "عقد سنوي" ? (
                        "12,990+"
                      ) : (
                        p.annual
                      )
                    ) : (
                      p.monthly
                    )}{" "}
                    <span className="text-sm font-medium text-slate-500">
                      {billing === "annual" ? "ر.س/سنة" : "ر.س/شهر"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {billing === "annual"
                      ? p.annual === "عقد سنوي"
                        ? "بعقد سنوي مخصص"
                        : `يعادل ${p.monthly} ر.س شهرياً (خصم شهرين)`
                      : p.annual === "عقد سنوي"
                        ? "أو سنوياً: بعقد مخصص (من 12,990 ر.س)"
                        : `أو سنوياً: ${p.annual} ر.س`}
                  </div>
                </div>

                <ul className="space-y-2 text-xs text-slate-700 pt-2">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={`/signup?plan=${p.id}&billing=${billing}`}
                onClick={(e) => e.stopPropagation()}
                className={`relative z-10 block text-center rounded-xl py-2.5 text-xs font-semibold transition-all ${
                  isSelected
                    ? "bg-[#0f3d3e] text-white hover:bg-[#0b2e2f] shadow-sm"
                    : "border border-slate-300 text-slate-800 hover:bg-slate-50"
                }`}
              >
                {isSelected ? "ابدأ التجربة بهذه الباقة" : "ابدأ التجربة المجانية"}
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}

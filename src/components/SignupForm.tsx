"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

const PLAN_LABELS: Record<string, string> = {
  starter: "Starter (البداية)",
  growth: "Growth (النمو)",
  business: "Business (الأعمال)",
  enterprise: "Enterprise / مكاتب المحاسبة",
};

export function SignupForm({
  initialPlan,
  initialBilling,
}: {
  initialPlan: string | null;
  initialBilling: "monthly" | "annual";
}) {
  const selectedPlan = initialPlan && PLAN_LABELS[initialPlan] ? initialPlan : null;
  const [fullName, setFullName] = useState("");
  const [orgNameAr, setOrgNameAr] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptedPdpl, setAcceptedPdpl] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setIsSuccess(false);
    if (!acceptedPdpl) {
      setMessage("يجب الموافقة الصريحة على الشروط وسياسة الخصوصية (PDPL).");
      return;
    }
    if (!isSupabaseConfigured()) {
      setMessage("لم يتم ربط متغيرات Supabase في ملف .env.local بعد.");
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/onboarding`,
          data: {
            full_name: fullName.trim(),
            pending_org_name_ar: orgNameAr.trim(),
            selected_plan: selectedPlan ?? undefined,
            selected_billing: selectedPlan ? initialBilling : undefined,
          },
        },
      });
      if (error) {
        setMessage(error.message);
        return;
      }
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setMessage(
          "هذا البريد الإلكتروني مسجّل ومؤكّد مسبقاً، لذلك لم يُرسل رابط تحقق جديد. انتقل إلى صفحة تسجيل الدخول، أو اضغط (نسيت كلمة المرور؟) هناك لإعادة تعيينها.",
        );
        return;
      }
      setIsSuccess(true);
      setMessage(
        "تم إرسال رابط التحقق إلى بريدك الإلكتروني. افتحه من نفس الجهاز أو المتصفح لإكمال إعداد منشأتك.",
      );
    } catch {
      setMessage("تعذر الاتصال بالخادم لإتمام التسجيل. تحقق من الاتصال وحاول مجدداً.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm space-y-6">
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-slate-900">إنشاء حساب منشأة في حصّل</h1>
          <p className="text-xs text-slate-500">
            تجربة مجانية 14 يوماً — دون طلب بطاقة ائتمان
          </p>
          {selectedPlan && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-medium text-teal-900">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                الباقة المختارة: {PLAN_LABELS[selectedPlan]} ({initialBilling === "annual" ? "سنوي" : "شهري"})
              </span>
            </div>
          )}
        </div>

        <form onSubmit={handleSignup} method="post" className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">الاسم الكامل</label>
            <input
              type="text"
              name="fullName"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              اسم المنشأة (بالعربية)
            </label>
            <input
              type="text"
              name="orgNameAr"
              required
              value={orgNameAr}
              onChange={(e) => setOrgNameAr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              البريد الإلكتروني الرسمي
            </label>
            <input
              type="email"
              name="email"
              autoComplete="email"
              required
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">كلمة المرور</label>
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              required
              minLength={10}
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={acceptedPdpl}
              onChange={(e) => setAcceptedPdpl(e.target.checked)}
              className="mt-0.5 rounded border-slate-300"
            />
            <span>
              أوافق على الشروط والأحكام وسياسة الخصوصية وحماية البيانات الشخصية (PDPL).
            </span>
          </label>

          {message && (
            <div
              className={`rounded-lg border p-3 text-xs ${
                isSuccess
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#0f3d3e] py-2.5 text-sm font-semibold text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
          >
            {loading ? "جاري الإنشاء..." : "إنشاء الحساب والمنشأة"}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-100">
          <Link href="/login" className="font-semibold text-teal-900 hover:underline">
            لديك حساب بالفعل؟ تسجيل الدخول
          </Link>
          <Link href="/" className="hover:underline">
            الرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

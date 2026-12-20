"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2 } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function OnboardingPage() {
  const router = useRouter();
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [crNumber, setCrNumber] = useState("");
  const [city, setCity] = useState("الرياض");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured()) {
      setMessage("متغيرات Supabase غير مهيأة بعد.");
      return;
    }

    setLoading(true);
    setMessage(null);
    const supabase = createClient();

    const { data, error } = await supabase.rpc("create_organization_workspace", {
      p_name_ar: nameAr,
      p_name_en: nameEn || undefined,
      p_cr_number: crNumber || undefined,
      p_city: city || undefined,
    });

    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    if (data) {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-teal-50 text-teal-900 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">إعداد منشأتك في حصّل</h1>
            <p className="text-xs text-slate-500">
              يُنشئ مساحة عمل معزولة (RLS) مع تجربة مجانية 14 يوماً على باقة Growth
            </p>
          </div>
        </div>

        <form onSubmit={handleCreateOrg} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              اسم المنشأة (بالعربية) *
            </label>
            <input
              type="text"
              required
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="مثال: شركة المدار للصيانة والتشغيل"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              اسم المنشأة (بالإنجليزية — اختياري)
            </label>
            <input
              type="text"
              dir="ltr"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Al-Madar Maintenance Co."
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                السجل التجاري (اختياري)
              </label>
              <input
                type="text"
                dir="ltr"
                value={crNumber}
                onChange={(e) => setCrNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                placeholder="1010XXXXXX"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">المدينة</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {message && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-xs text-rose-800">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#0f3d3e] py-2.5 text-sm font-semibold text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
          >
            {loading ? "جاري تهيئة المساحة..." : "إنشاء المنشأة والدخول للنظام"}
          </button>
        </form>

        <div className="text-xs text-slate-500 text-center">
          <Link href="/" className="hover:underline">
            العودة إلى لوحة التحكم
          </Link>
        </div>
      </div>
    </div>
  );
}

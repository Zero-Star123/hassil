"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    if (password.length < 10) {
      setMessage({ type: "error", text: "كلمة المرور يجب أن تكون 10 أحرف على الأقل." });
      return;
    }
    if (password !== confirmPassword) {
      setMessage({ type: "error", text: "كلمتا المرور غير متطابقتين." });
      return;
    }
    if (!isSupabaseConfigured()) {
      setMessage({ type: "error", text: "متغيرات Supabase غير مهيأة بعد." });
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setMessage({
          type: "error",
          text:
            error.message.toLowerCase().includes("auth session missing")
              ? "انتهت صلاحية رابط الاستعادة أو لم يُفتح بشكل صحيح. اطلب رابطاً جديداً من صفحة تسجيل الدخول."
              : error.message,
        });
        return;
      }

      setMessage({
        type: "ok",
        text: "تم تحديث كلمة المرور بنجاح! جاري تحويلك إلى المنصة...",
      });
      setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 1200);
    } catch {
      setMessage({ type: "error", text: "تعذر تحديث كلمة المرور حالياً. حاول مجدداً." });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-900">
            <KeyRound className="w-5 h-5" />
          </span>
          <div>
            <h1 className="text-xl font-bold text-slate-900">تعيين كلمة مرور جديدة</h1>
            <p className="text-xs text-slate-500">اختر كلمة مرور قوية مكونة من 10 أحرف على الأقل</p>
          </div>
        </div>

        <form onSubmit={handleUpdatePassword} method="post" className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">كلمة المرور الجديدة</label>
            <input
              type="password"
              required
              minLength={10}
              dir="ltr"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">تأكيد كلمة المرور</label>
            <input
              type="password"
              required
              minLength={10}
              dir="ltr"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          {message && (
            <div
              className={`rounded-lg border p-3 text-xs ${
                message.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {message.text}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#0f3d3e] py-2.5 text-sm font-semibold text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
          >
            {loading ? "جاري الحفظ..." : "حفظ كلمة المرور الجديدة"}
          </button>
        </form>

        <div className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
          <Link href="/login" className="text-teal-900 font-semibold hover:underline">
            العودة إلى تسجيل الدخول
          </Link>
        </div>
      </div>
    </div>
  );
}

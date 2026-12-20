"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

function sanitizeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!isSupabaseConfigured()) {
      setMessage("لم يتم ربط متغيرات Supabase في ملف .env.local بعد.");
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        if (error.message.toLowerCase().includes("email not confirmed")) {
          setMessage("لم يتم تأكيد البريد الإلكتروني بعد. افتح رسالة التوثيق في بريدك ثم حاول مجدداً.");
        } else if (error.message.toLowerCase().includes("invalid login credentials")) {
          setMessage("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
        } else {
          setMessage(error.message);
        }
        return;
      }
      const nextPath = sanitizeNextPath(
        new URLSearchParams(window.location.search).get("next"),
      );
      router.push(nextPath);
      router.refresh();
    } catch {
      setMessage("تعذر الاتصال بخادم تسجيل الدخول. تحقق من الإنترنت ثم حاول مجدداً.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResetPassword() {
    if (!email.trim()) {
      setMessage("أدخل بريدك الإلكتروني أولاً لإرسال رابط استعادة كلمة المرور.");
      return;
    }
    if (!isSupabaseConfigured()) {
      setMessage("متغيرات Supabase غير مهيأة بعد.");
      return;
    }
    setLoading(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
      });
      setMessage(
        error ? error.message : "تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني إن كان مسجلاً.",
      );
    } catch {
      setMessage("تعذر إرسال رابط الاستعادة حالياً. حاول مرة أخرى.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm space-y-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0f3d3e] text-white font-bold">
              ح
            </span>
            <h1 className="text-xl font-bold text-slate-900">تسجيل الدخول إلى حصّل</h1>
          </div>
          <p className="text-xs text-slate-500">
            منصة إدارة المستحقات والتحصيل المالي للشركات السعودية
          </p>
        </div>

        <form onSubmit={handleLogin} method="post" className="space-y-4">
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
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              placeholder="finance@company.sa"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">كلمة المرور</label>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          {message && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#0f3d3e] py-2.5 text-sm font-semibold text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
          >
            {loading ? "جاري التحقق..." : "دخول"}
          </button>

          <button
            type="button"
            onClick={handleResetPassword}
            className="w-full text-center text-xs text-teal-900 hover:underline cursor-pointer"
          >
            نسيت كلمة المرور؟
          </button>
        </form>

        <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex items-start gap-2 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-teal-800 shrink-0 mt-0.5" />
          <span>لن يطلب حصّل كلمة مرور نظامك المحاسبي أبداً.</span>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-600 pt-2 border-t border-slate-100">
          <Link href="/signup" className="font-semibold text-teal-900 hover:underline">
            إنشاء حساب منشأة جديد
          </Link>
          <Link href="/" className="hover:underline">
            العودة للرئيسية
          </Link>
        </div>
      </div>
    </div>
  );
}

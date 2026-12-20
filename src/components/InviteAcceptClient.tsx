"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserCheck } from "lucide-react";

export function InviteAcceptClient({
  token,
  userEmail,
}: {
  token: string;
  userEmail: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  async function acceptInvite() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/invitations/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.error ?? "تعذر قبول الدعوة" });
        return;
      }
      setMessage({ type: "ok", text: "تم الانضمام للمنشأة بنجاح! جاري تحويلك للوحة التحكم..." });
      setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 900);
    } catch {
      setMessage({ type: "error", text: "تعذر الاتصال بالخادم" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-sm space-y-5 text-center">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-900 mx-auto">
          <UserCheck className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h1 className="text-xl font-bold text-slate-900">دعوة للانضمام إلى منشأة في حصّل</h1>
          <p className="text-xs text-slate-500">
            {userEmail
              ? `أنت مسجّل الدخول حالياً بـ ${userEmail}`
              : "سجّل دخولك أو أنشئ حساباً بنفس البريد المدعو لقبول الدعوة."}
          </p>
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

        {userEmail ? (
          <button
            type="button"
            disabled={busy || !token}
            onClick={acceptInvite}
            className="w-full rounded-lg bg-[#0f3d3e] py-2.5 text-sm font-semibold text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
          >
            {busy ? "جاري التفعيل..." : "قبول الدعوة والدخول للمنشأة"}
          </button>
        ) : (
          <div className="flex flex-col gap-2">
            <Link
              href={`/login?next=${encodeURIComponent(`/invite?token=${token}`)}`}
              className="w-full rounded-lg bg-[#0f3d3e] py-2.5 text-sm font-semibold text-white hover:bg-[#0b2e2f]"
            >
              تسجيل الدخول لقبول الدعوة
            </Link>
            <Link
              href={`/signup?invite=${encodeURIComponent(token)}`}
              className="w-full rounded-lg border border-slate-300 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              إنشاء حساب جديد
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

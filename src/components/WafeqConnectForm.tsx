"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";

export function WafeqConnectForm({ locale }: { locale: "ar" | "en" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/integrations/wafeq", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: apiKey.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "Connection failed" });
        return;
      }
      setMsg({
        type: "ok",
        text: locale === "ar" ? "تم ربط Wafeq وتشفير المفتاح بنجاح." : "Wafeq connected & encrypted.",
      });
      setApiKey("");
      setOpen(false);
      router.refresh();
    } catch {
      setMsg({ type: "error", text: locale === "ar" ? "تعذر الاتصال بالخادم" : "Network error" });
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0f3d3e] px-3 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f] cursor-pointer"
      >
        <KeyRound className="w-3.5 h-3.5" />
        <span>{locale === "ar" ? "ربط مفتاح Wafeq API" : "Connect Wafeq API Key"}</span>
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <input
        type="password"
        dir="ltr"
        required
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
        placeholder="Wafeq Read-Only API Key"
        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
      />
      {msg && (
        <div
          className={`rounded-md px-2.5 py-1.5 text-[11px] border ${
            msg.type === "error"
              ? "bg-rose-50 border-rose-200 text-rose-800"
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}
        >
          {msg.text}
        </div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs cursor-pointer"
        >
          {locale === "ar" ? "إلغاء" : "Cancel"}
        </button>
        <button
          type="submit"
          disabled={busy}
          className="flex-1 rounded-lg bg-[#0f3d3e] px-2.5 py-1.5 text-xs text-white disabled:opacity-60 cursor-pointer"
        >
          {busy ? "..." : locale === "ar" ? "تحقق وحفظ" : "Verify & Save"}
        </button>
      </div>
    </form>
  );
}

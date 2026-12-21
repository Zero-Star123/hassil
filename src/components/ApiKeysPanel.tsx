"use client";

import React, { useEffect, useState } from "react";
import { KeyRound, Lock, Plus, Trash2 } from "lucide-react";
import type { Locale } from "@/lib/i18n/dictionaries";
import { StatusBadge } from "./StatusBadge";

interface ApiKeyRow {
  id: string;
  label: string;
  key_prefix: string;
  revoked_at: string | null;
  created_at: string;
}

export function ApiKeysPanel({ locale }: { locale: Locale }) {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [label, setLabel] = useState("");
  const [newSecret, setNewSecret] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/settings/api-keys")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setEnabled(Boolean(d.enabled));
        setReason(d.reason ?? null);
        setKeys(d.keys ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function createKey(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setNewSecret(null);
    const res = await fetch("/api/settings/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: label.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(data.error ?? "Failed to create API key");
      return;
    }
    setKeys((prev) => [data.key, ...prev]);
    setNewSecret(data.secretKeyOnce);
    setLabel("");
  }

  async function revokeKey(id: string) {
    const res = await fetch("/api/settings/api-keys", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      setKeys((prev) =>
        prev.map((k) => (k.id === id ? { ...k, revoked_at: new Date().toISOString() } : k)),
      );
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-teal-800" />
          <h2 className="font-bold text-base text-slate-900">
            {locale === "ar" ? "مفاتيح API للربط البرمجي (Business+)" : "Tenant API Keys (Business+)"}
          </h2>
        </div>
        <StatusBadge label={enabled ? (locale === "ar" ? "مفعّلة" : "Unlocked") : "Business+"} variant={enabled ? "success" : "warning"} />
      </div>

      {loading ? (
        <p className="text-xs text-slate-500">...</p>
      ) : !enabled ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>{reason ?? (locale === "ar" ? "متاحة في باقة Business فأعلى." : "Available on Business and Enterprise.")}</span>
        </div>
      ) : (
        <>
          <form onSubmit={createKey} className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              minLength={2}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={locale === "ar" ? "اسم المفتاح (مثال: ربط ERP)" : "Key label (e.g. ERP Sync)"}
              className="flex-1 min-w-48 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f3d3e] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{locale === "ar" ? "توليد مفتاح" : "Create Key"}</span>
            </button>
          </form>

          {newSecret && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-1 text-xs">
              <div className="font-semibold text-emerald-900">
                {locale === "ar"
                  ? "انسخ هذا المفتاح الآن — لن يظهر مرة أخرى:"
                  : "Copy this key now — it will not be shown again:"}
              </div>
              <div dir="ltr" className="font-mono break-all text-slate-900 select-all">
                {newSecret}
              </div>
            </div>
          )}

          {msg && <div className="text-xs text-rose-700">{msg}</div>}

          {keys.length === 0 ? (
            <p className="text-xs text-slate-500">
              {locale === "ar" ? "لم يتم إنشاء مفاتيح API بعد." : "No API keys created yet."}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {keys.map((k) => (
                <div key={k.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{k.label}</div>
                    <div dir="ltr" className="font-mono text-[11px] text-slate-500">
                      {k.key_prefix}•••••••• · {k.created_at.slice(0, 10)}
                    </div>
                  </div>
                  {k.revoked_at ? (
                    <StatusBadge label={locale === "ar" ? "ملغي" : "Revoked"} variant="danger" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => revokeKey(k.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2 py-1 text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{locale === "ar" ? "إلغاء" : "Revoke"}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

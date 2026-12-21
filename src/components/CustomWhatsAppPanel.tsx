"use client";

import React, { useEffect, useState } from "react";
import { Lock, PhoneCall, Save } from "lucide-react";
import type { Locale } from "@/lib/i18n/dictionaries";
import { StatusBadge } from "./StatusBadge";

interface ChannelInfo {
  display_phone_label: string;
  phone_number_id: string;
  waba_id: string | null;
  status: string;
  updated_at: string;
}

export function CustomWhatsAppPanel({ locale }: { locale: Locale }) {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [channel, setChannel] = useState<ChannelInfo | null>(null);

  const [displayPhoneLabel, setDisplayPhoneLabel] = useState("");
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [wabaId, setWabaId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/reminders/channel")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        setEnabled(Boolean(d.enabled));
        setReason(d.reason ?? null);
        setChannel(d.channel ?? null);
        if (d.channel) {
          setDisplayPhoneLabel(d.channel.display_phone_label ?? "");
          setPhoneNumberId(d.channel.phone_number_id ?? "");
          setWabaId(d.channel.waba_id ?? "");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function saveChannel(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/reminders/channel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayPhoneLabel,
          phoneNumberId,
          wabaId: wabaId || null,
          accessToken,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "error", text: data.error ?? "Failed to save WhatsApp channel" });
        return;
      }
      setChannel(data.channel);
      setAccessToken("");
      setMsg({
        type: "ok",
        text:
          locale === "ar"
            ? "تم حفظ رقم واتساب الخاص وتشفير التوكن بنجاح."
            : "Custom WhatsApp channel encrypted and saved.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
          <PhoneCall className="w-4 h-4 text-teal-800" />
          <span>{locale === "ar" ? "ربط رقم واتساب خاص بالمنشأة (Business+)" : "Custom WhatsApp Business Number (Business+)"}</span>
        </div>
        <StatusBadge
          label={channel ? channel.status : enabled ? (locale === "ar" ? "مفعّلة" : "Unlocked") : "Business+"}
          variant={channel ? "success" : enabled ? "primary" : "warning"}
        />
      </div>

      {loading ? (
        <p className="text-xs text-slate-500">...</p>
      ) : !enabled ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>{reason ?? (locale === "ar" ? "متاحة في باقة Business فأعلى." : "Available on Business and Enterprise.")}</span>
        </div>
      ) : (
        <form onSubmit={saveChannel} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              dir="ltr"
              value={displayPhoneLabel}
              onChange={(e) => setDisplayPhoneLabel(e.target.value)}
              placeholder="+96650XXXXXXX"
              className="rounded-lg border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              required
              dir="ltr"
              value={phoneNumberId}
              onChange={(e) => setPhoneNumberId(e.target.value)}
              placeholder="Meta Phone Number ID"
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
            <input
              type="text"
              dir="ltr"
              value={wabaId}
              onChange={(e) => setWabaId(e.target.value)}
              placeholder="WABA ID (optional)"
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono"
            />
          </div>
          <input
            type="password"
            required
            dir="ltr"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            placeholder="Meta Permanent Access Token (encrypted with AES-256-GCM)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
          />
          {msg && (
            <div
              className={`rounded-lg border px-3 py-2 ${
                msg.type === "error"
                  ? "bg-rose-50 border-rose-200 text-rose-800"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
              }`}
            >
              {msg.text}
            </div>
          )}
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f3d3e] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#0b2e2f] disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "..." : locale === "ar" ? "حفظ وتشفير الرقم" : "Encrypt & Save Channel"}</span>
          </button>
        </form>
      )}
    </div>
  );
}

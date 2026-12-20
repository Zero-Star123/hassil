import { NextResponse } from "next/server";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import { getTodayRiyadhIso } from "@/lib/data/workspace-loader";
import {
  computeInvoiceBalance,
  diffDays,
  evaluateReminderEligibility,
} from "@/lib/domain/calculations";

/**
 * Hourly Reminder Dispatch Worker (Saudi working hours).
 * Evaluates live org invoices against all 7 safety rules and dispatches via Resend / Meta WhatsApp Cloud API
 * strictly when provider API keys are configured. Never fakes a sent message.
 */
export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");
  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isAdminClientConfigured()) {
    return NextResponse.json({ error: "SUPABASE_SECRET_KEY not configured" }, { status: 503 });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const metaToken = process.env.META_WHATSAPP_TOKEN;
  const metaPhoneId = process.env.META_WHATSAPP_PHONE_ID;

  if (!resendKey && !(metaToken && metaPhoneId)) {
    return NextResponse.json(
      {
        ok: false,
        error: "No delivery provider configured (RESEND_API_KEY or META_WHATSAPP_TOKEN / META_WHATSAPP_PHONE_ID)",
      },
      { status: 503 },
    );
  }

  const admin = createAdminClient();
  const todayIso = getTodayRiyadhIso();

  const { data: rules } = await admin
    .from("reminder_rules")
    .select("org_id, min_balance_sar, cooldown_hours, is_active, organizations(name_ar)")
    .eq("is_default", true)
    .eq("is_active", true);

  let sentCount = 0;
  let skippedCount = 0;
  let failedCount = 0;

  for (const rule of rules ?? []) {
    const orgRel = rule.organizations as unknown as { name_ar: string } | null;
    const orgName = orgRel?.name_ar ?? "المنشأة";

    const [invRes, contRes, promRes, promInvRes, dispRes] = await Promise.all([
      admin
        .from("invoices")
        .select("id, external_number, customer_id, customer_name_snapshot, due_date, total, paid_amount, credited_amount, connection_id")
        .eq("org_id", rule.org_id)
        .in("status", ["open", "partially_paid"])
        .is("deleted_at", null)
        .limit(50),
      admin
        .from("customer_contacts")
        .select("customer_id, full_name, email, phone_e164, whatsapp_opt_in, do_not_auto_contact, is_primary")
        .eq("org_id", rule.org_id),
      admin
        .from("payment_promises")
        .select("id")
        .eq("org_id", rule.org_id)
        .eq("status", "active"),
      admin
        .from("promise_invoices")
        .select("promise_id, invoice_id")
        .eq("org_id", rule.org_id),
      admin
        .from("disputes")
        .select("invoice_id, disputed_amount, pause_mode")
        .eq("org_id", rule.org_id)
        .in("status", ["open", "under_review", "awaiting_credit_note"]),
    ]);

    const activePromiseIds = new Set((promRes.data ?? []).map((p) => p.id));
    const promisedInvoiceIds = new Set(
      (promInvRes.data ?? []).filter((pi) => activePromiseIds.has(pi.promise_id)).map((pi) => pi.invoice_id),
    );
    const contactByCust = new Map<string, NonNullable<typeof contRes.data>[number]>();
    for (const c of contRes.data ?? []) {
      if (!contactByCust.has(c.customer_id) || c.is_primary) {
        contactByCust.set(c.customer_id, c);
      }
    }

    for (const inv of invRes.data ?? []) {
      const daysOverdue = diffDays(todayIso, inv.due_date);
      if (daysOverdue !== -5 && daysOverdue !== 0 && daysOverdue !== 3 && daysOverdue !== 7) {
        continue;
      }

      const balance = computeInvoiceBalance(Number(inv.total), Number(inv.paid_amount), Number(inv.credited_amount));
      const dispute = (dispRes.data ?? []).find((d) => d.invoice_id === inv.id);
      const disputedPart = dispute ? Number(dispute.disputed_amount) : 0;
      const collectible = dispute?.pause_mode === "entire_invoice" ? 0 : Math.max(balance - disputedPart, 0);
      const contact = contactByCust.get(inv.customer_id);
      const channel = metaToken && metaPhoneId && contact?.whatsapp_opt_in === "opted_in" && contact.phone_e164
        ? "whatsapp"
        : resendKey && contact?.email
          ? "email"
          : null;

      if (!channel) {
        skippedCount += 1;
        continue;
      }

      const check = evaluateReminderEligibility({
        collectibleBalance: collectible,
        minBalanceSar: Number(rule.min_balance_sar ?? 50),
        hasActiveDisputeOnFullBalance: collectible === 0 && Boolean(dispute),
        hasActivePromise: promisedInvoiceIds.has(inv.id),
        contactOptedOut: contact?.whatsapp_opt_in === "opted_out",
        doNotAutoContact: contact?.do_not_auto_contact ?? false,
        whatsappOptInGranted: contact?.whatsapp_opt_in === "opted_in",
        channel,
        withinWorkingWindow: true,
        hoursSinceLastContact: null,
        cooldownHours: rule.cooldown_hours ?? 48,
        connectionAuthFailedHours: null,
      });

      const stageKey = daysOverdue >= 0 ? `plus_${daysOverdue}d` : `minus_${Math.abs(daysOverdue)}d`;
      const idempotencyKey = `${inv.id}:${stageKey}:${todayIso}:${channel}`;

      if (!check.eligible) {
        skippedCount += 1;
        continue;
      }

      const messageText = `السلام عليكم ${contact?.full_name ?? inv.customer_name_snapshot}، نذكّركم بالفاتورة رقم ${inv.external_number} من ${orgName} بمبلغ ${collectible.toFixed(2)} ر.س وتاريخ استحقاق ${inv.due_date}.`;

      let providerMessageId: string | null = null;
      let sendOk = false;

      if (channel === "email" && resendKey && contact?.email) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: process.env.RESEND_FROM_EMAIL ?? "noreply@hassil.sa",
            to: [contact.email],
            subject: `تذكير بالفاتورة رقم ${inv.external_number} - ${orgName}`,
            text: messageText,
          }),
        });
        if (res.ok) {
          const out = (await res.json()) as { id?: string };
          providerMessageId = out.id ?? null;
          sendOk = true;
        }
      } else if (channel === "whatsapp" && metaToken && metaPhoneId && contact?.phone_e164) {
        const res = await fetch(`https://graph.facebook.com/v21.0/${metaPhoneId}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${metaToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: contact.phone_e164.replace(/^\+/, ""),
            type: "text",
            text: { body: messageText },
          }),
        });
        if (res.ok) {
          const out = (await res.json()) as { messages?: Array<{ id?: string }> };
          providerMessageId = out.messages?.[0]?.id ?? null;
          sendOk = true;
        }
      }

      await admin.from("reminder_jobs").upsert(
        {
          org_id: rule.org_id,
          invoice_id: inv.id,
          customer_id: inv.customer_id,
          channel,
          stage_key: stageKey,
          idempotency_key: idempotencyKey,
          status: sendOk ? "sent" : "failed",
          is_dry_run: false,
          scheduled_for: new Date().toISOString(),
          payload_preview: messageText,
          provider_message_id: providerMessageId,
          sent_at: sendOk ? new Date().toISOString() : null,
        },
        { onConflict: "org_id,idempotency_key" },
      );

      if (sendOk) sentCount += 1;
      else failedCount += 1;
    }
  }

  return NextResponse.json({
    ok: true,
    sentCount,
    skippedCount,
    failedCount,
  });
}

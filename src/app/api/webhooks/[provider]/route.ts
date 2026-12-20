import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getConnectorAdapter } from "@/connectors/registry";
import type { ConnectorId } from "@/connectors/interface";
import { createAdminClient, isAdminClientConfigured } from "@/lib/supabase/admin";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Signed Webhook Ingestion Gateway (Section 5.4 & 11.1).
 * Validates HMAC signature fast and processes subscription activations, WhatsApp delivery receipts, and audit trails.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  const rawBody = await request.text();
  const headerObj: Record<string, string | undefined> = {};
  request.headers.forEach((value, key) => {
    headerObj[key.toLowerCase()] = value;
  });

  if (provider === "zoho_sa") {
    const secret = process.env.ZOHO_SA_WEBHOOK_SECRET ?? "";
    const adapter = getConnectorAdapter("zoho_sa" as ConnectorId);
    if (!secret) {
      return NextResponse.json(
        { error: "ZOHO_SA_WEBHOOK_SECRET not configured" },
        { status: 503 },
      );
    }
    const valid = adapter?.verifyWebhook?.(headerObj, rawBody, secret) ?? false;
    if (!valid) {
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
    }
    if (isAdminClientConfigured()) {
      const admin = createAdminClient();
      await admin.from("audit_events").insert({
        actor_type: "system",
        action: "webhook.zoho_sa_received",
        entity_type: "connections",
        entity_id: "zoho_sa",
        after_json: { bytes: rawBody.length, received_at: new Date().toISOString() },
      });
    }
    return NextResponse.json({ received: true, provider, status: "processed" });
  }

  if (provider === "whatsapp") {
    const secret = process.env.META_APP_SECRET ?? "";
    const sig = headerObj["x-hub-signature-256"];
    if (!secret || !sig) {
      return NextResponse.json({ error: "Meta webhook verification not configured" }, { status: 503 });
    }
    const expected = `sha256=${crypto.createHmac("sha256", secret).update(rawBody).digest("hex")}`;
    const a = Buffer.from(sig, "utf8");
    const b = Buffer.from(expected, "utf8");
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return NextResponse.json({ error: "Invalid Meta signature" }, { status: 401 });
    }

    if (isAdminClientConfigured()) {
      const payload = safeJsonParse(rawBody) as {
        entry?: Array<{
          changes?: Array<{
            value?: {
              statuses?: Array<{ id?: string; status?: string }>;
            };
          }>;
        }>;
      } | null;

      const statuses =
        payload?.entry?.flatMap((e) => e.changes?.flatMap((c) => c.value?.statuses ?? []) ?? []) ?? [];
      if (statuses.length > 0) {
        const admin = createAdminClient();
        for (const st of statuses) {
          if (!st.id || !st.status) continue;
          const mapped =
            st.status === "sent" || st.status === "delivered" || st.status === "read" || st.status === "failed"
              ? st.status
              : null;
          if (!mapped) continue;
          await admin
            .from("reminder_jobs")
            .update({
              status: mapped,
              sent_at: mapped === "sent" || mapped === "delivered" ? new Date().toISOString() : undefined,
            })
            .eq("provider_message_id", st.id);
        }
      }
    }

    return NextResponse.json({ received: true, provider, status: "processed" });
  }

  if (provider === "moyasar" || provider === "tap") {
    const secret =
      provider === "moyasar" ? process.env.MOYASAR_WEBHOOK_SECRET : process.env.TAP_WEBHOOK_SECRET;
    if (!secret) {
      return NextResponse.json({ error: `${provider} webhook secret not configured` }, { status: 503 });
    }
    const provided = headerObj["x-webhook-secret"] ?? headerObj["hashstring"] ?? "";
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    if (!provided || (provided !== secret && provided !== expected)) {
      return NextResponse.json({ error: "Invalid payment gateway signature" }, { status: 401 });
    }

    const payload = safeJsonParse(rawBody) as {
      type?: string;
      status?: string;
      id?: string;
      data?: {
        id?: string;
        status?: string;
        amount?: number;
        metadata?: {
          org_id?: string;
          plan_id?: string;
          billing_cycle?: string;
        };
      };
      metadata?: {
        org_id?: string;
        plan_id?: string;
        billing_cycle?: string;
      };
    } | null;

    const paymentObj = payload?.data ?? payload;
    const rawStatus = (paymentObj?.status ?? "").toLowerCase();
    const isPaid =
      rawStatus === "paid" ||
      rawStatus === "captured" ||
      payload?.type === "payment_paid" ||
      payload?.type === "invoice_paid";
    const meta = paymentObj?.metadata ?? payload?.metadata;

    if (isPaid && meta?.org_id && meta.plan_id && isAdminClientConfigured()) {
      const admin = createAdminClient();
      const { data: plan } = await admin
        .from("plans")
        .select("id")
        .eq("id", meta.plan_id)
        .maybeSingle();

      if (plan) {
        const cycle = meta.billing_cycle === "annual" ? "annual" : "monthly";
        const now = new Date();
        const periodEnd = new Date(now);
        periodEnd.setUTCDate(periodEnd.getUTCDate() + (cycle === "annual" ? 365 : 30));

        const subUpdate: Database["public"]["Tables"]["subscriptions"]["Update"] = {
          plan_id: plan.id,
          billing_cycle: cycle,
          status: "active",
          gateway: provider,
          current_period_start: now.toISOString(),
          current_period_end: periodEnd.toISOString(),
          grace_until: null,
          updated_at: now.toISOString(),
        };

        await admin
          .from("subscriptions")
          .update(subUpdate)
          .eq("org_id", meta.org_id);

        await admin.from("audit_events").insert({
          org_id: meta.org_id,
          actor_type: "system",
          action: "subscription.activated_via_webhook",
          entity_type: "subscriptions",
          entity_id: meta.org_id,
          after_json: {
            gateway: provider,
            gateway_ref: paymentObj?.id ?? null,
            plan_id: plan.id,
            billing_cycle: cycle,
            current_period_end: periodEnd.toISOString(),
          },
        });
      }
    }

    return NextResponse.json({ received: true, provider, status: "processed" });
  }

  return NextResponse.json({ error: `Unsupported webhook provider: ${provider}` }, { status: 404 });
}

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Meta WhatsApp Cloud API verification challenge handler. */
export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> },
) {
  const { provider } = await context.params;
  if (provider !== "whatsapp") {
    return NextResponse.json({ error: "Method not supported" }, { status: 405 });
  }

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expectedToken = process.env.META_VERIFY_TOKEN;

  if (mode === "subscribe" && expectedToken && token === expectedToken && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

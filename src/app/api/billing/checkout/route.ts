import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";

const checkoutSchema = z.object({
  planId: z.enum(["starter", "growth", "business", "enterprise"]),
  billingCycle: z.enum(["monthly", "annual"]),
});

/**
 * Initiates a Moyasar SaaS subscription checkout.
 * Strictly reads exact VAT-inclusive SAR pricing from public.plans on the server (prices already include 15% VAT).
 */
export async function POST(request: Request) {
  const auth = await requireOrgContext("billing:manage");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات الباقة غير صالحة" }, { status: 400 });
  }

  const secretKey = process.env.MOYASAR_SECRET_KEY;
  if (!secretKey) {
    return NextResponse.json(
      {
        error:
          "بوابة الدفع الحية (MOYASAR_SECRET_KEY) غير مضافة في متغيرات البيئة بعد. يتم تفعيلها بعد استخراج حساب التاجر التجاري.",
      },
      { status: 503 },
    );
  }

  const { ctx } = auth;
  const { data: plan } = await ctx.supabase
    .from("plans")
    .select("id, name_ar, price_monthly_sar, price_annual_sar")
    .eq("id", parsed.data.planId)
    .single();

  if (!plan) {
    return NextResponse.json({ error: "الباقة غير موجودة" }, { status: 404 });
  }

  const baseSar =
    parsed.data.billingCycle === "annual"
      ? Number(plan.price_annual_sar)
      : Number(plan.price_monthly_sar);
  // Prices in public.plans are VAT-inclusive (15% Saudi VAT included).
  const totalWithVatHalalas = Math.round(baseSar * 100);
  const netBeforeVatSar = Math.round((baseSar / 1.15) * 100) / 100;
  const vatAmountSar = Math.round((baseSar - netBeforeVatSar) * 100) / 100;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3001";

  const basicAuth = Buffer.from(`${secretKey}:`).toString("base64");
  const res = await fetch("https://api.moyasar.com/v1/invoices", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: totalWithVatHalalas,
      currency: "SAR",
      description: `HASSIL ${plan.id.toUpperCase()} (${parsed.data.billingCycle}) incl. 15% VAT`,
      callback_url: `${appUrl}/settings?billing=callback`,
      metadata: {
        org_id: ctx.orgId,
        plan_id: plan.id,
        billing_cycle: parsed.data.billingCycle,
        net_before_vat_sar: netBeforeVatSar,
        vat_15_sar: vatAmountSar,
        vat_inclusive: true,
      },
    }),
  });

  if (!res.ok) {
    return NextResponse.json({ error: `Moyasar invoice error: ${res.status}` }, { status: 502 });
  }

  const invoice = (await res.json()) as { id: string; url: string };

  await logAuditEvent(ctx, {
    action: "billing.checkout_created",
    entityType: "subscriptions",
    entityId: ctx.orgId,
    after: {
      plan_id: plan.id,
      billing_cycle: parsed.data.billingCycle,
      amount_halalas: totalWithVatHalalas,
      gateway_invoice_id: invoice.id,
    },
  });

  return NextResponse.json({ ok: true, checkoutUrl: invoice.url, invoiceId: invoice.id });
}

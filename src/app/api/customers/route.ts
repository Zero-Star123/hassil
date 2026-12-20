import { NextResponse } from "next/server";
import { z } from "zod";
import { logAuditEvent, requireOrgContext } from "@/lib/data/auth-context";
import { normalizeArabicName, normalizeSaudiPhoneE164 } from "@/lib/domain/calculations";
import { checkOrgQuota } from "@/lib/security/entitlements";

const createCustomerSchema = z.object({
  legalName: z.string().min(2).max(200),
  taxNumber: z.string().max(30).optional().nullable(),
  crNumber: z.string().max(30).optional().nullable(),
  defaultTermsDays: z.number().int().min(0).max(365).optional(),
  riskTag: z.enum(["low", "normal", "high", "vip"]).optional(),
  contactName: z.string().min(2).max(120),
  contactRole: z.enum(["accounting", "procurement", "finance_manager", "executive", "other"]).optional(),
  phoneRaw: z.string().max(30).optional().nullable(),
  email: z.string().email().optional().or(z.literal("")).nullable(),
  whatsappOptIn: z.enum(["not_requested", "opted_in", "opted_out"]).optional(),
  doNotAutoContact: z.boolean().optional(),
});

export async function POST(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = createCustomerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "بيانات العميل غير صالحة", details: parsed.error.flatten() }, { status: 400 });
  }

  const d = parsed.data;
  const { ctx } = auth;

  const quota = await checkOrgQuota(ctx, "customers", 1);
  if (!quota.allowed) {
    return NextResponse.json({ error: quota.reason }, { status: 403 });
  }

  const phoneE164 = d.phoneRaw ? normalizeSaudiPhoneE164(d.phoneRaw) : null;

  const { data: customer, error: custErr } = await ctx.supabase
    .from("customers")
    .insert({
      org_id: ctx.orgId,
      legal_name: d.legalName.trim(),
      normalized_name: normalizeArabicName(d.legalName),
      tax_number: d.taxNumber?.trim() || null,
      cr_number: d.crNumber?.trim() || null,
      default_terms_days: d.defaultTermsDays ?? 30,
      risk_tag: d.riskTag ?? "normal",
    })
    .select("*")
    .single();

  if (custErr || !customer) {
    return NextResponse.json({ error: custErr?.message ?? "Failed to create customer" }, { status: 400 });
  }

  await ctx.supabase.from("customer_contacts").insert({
    org_id: ctx.orgId,
    customer_id: customer.id,
    full_name: d.contactName.trim(),
    role_title: d.contactRole ?? "accounting",
    phone_e164: phoneE164,
    email: d.email?.trim() || null,
    whatsapp_opt_in: d.whatsappOptIn ?? "not_requested",
    opt_in_at: d.whatsappOptIn === "opted_in" ? new Date().toISOString() : null,
    opt_in_source: d.whatsappOptIn === "opted_in" ? "manual_entry" : null,
    do_not_auto_contact: d.doNotAutoContact ?? false,
    is_primary: true,
  });

  await logAuditEvent(ctx, {
    action: "customer.created",
    entityType: "customers",
    entityId: customer.id,
    after: { legal_name: customer.legal_name, risk_tag: customer.risk_tag },
  });

  return NextResponse.json({ ok: true, customer }, { status: 201 });
}

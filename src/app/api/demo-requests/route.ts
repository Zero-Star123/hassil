import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizeSaudiPhoneE164 } from "@/lib/domain/calculations";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

const demoSchema = z.object({
  fullName: z.string().min(2).max(120),
  companyName: z.string().min(2).max(160),
  email: z.string().email(),
  phoneRaw: z.string().min(8).max(30),
  accountingSystem: z.string().min(2).max(80),
  monthlyInvoicesBand: z.string().min(1).max(60),
  monthlyCreditSalesSar: z.string().max(60).optional(),
  pdplConsent: z.literal(true),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = demoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "يرجى إكمال الحقول المطلوبة والموافقة الصريحة على الخصوصية (PDPL)." },
      { status: 400 },
    );
  }

  const d = parsed.data;
  const phoneE164 = normalizeSaudiPhoneE164(d.phoneRaw);
  if (!phoneE164) {
    return NextResponse.json(
      { error: "يرجى إدخال رقم جوال سعودي صحيح (مثال: 0501234567)." },
      { status: 400 },
    );
  }

  if (!isSupabaseServerConfigured()) {
    return NextResponse.json(
      { error: "خدمة حفظ الطلبات غير مهيأة حالياً (Supabase غير متصل)." },
      { status: 503 },
    );
  }

  const supabase = await createClient();
  // demo_requests is created in migration 006; call typed insert cleanly
  const { error } = await (supabase as unknown as {
    from: (table: string) => {
      insert: (row: Record<string, unknown>) => Promise<{ error: { message: string } | null }>;
    };
  })
    .from("demo_requests")
    .insert({
      full_name: d.fullName.trim(),
      company_name: d.companyName.trim(),
      email: d.email.trim().toLowerCase(),
      phone_e164: phoneE164,
      accounting_system: d.accountingSystem,
      monthly_invoices_band: d.monthlyInvoicesBand,
      monthly_credit_sales_sar: d.monthlyCreditSalesSar || null,
      pdpl_consent: true,
    });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, saved: "supabase" }, { status: 201 });
}

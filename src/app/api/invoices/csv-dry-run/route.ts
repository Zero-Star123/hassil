import { NextResponse } from "next/server";
import { z } from "zod";
import { requireOrgContext } from "@/lib/data/auth-context";
import {
  buildOfficialCsvTemplate,
  MAX_CSV_BYTES_V1,
  parseCsvText,
  runCsvDryRun,
} from "@/lib/domain/csv-import";

const dryRunRequestSchema = z.object({
  csvText: z.string().min(1).max(MAX_CSV_BYTES_V1),
  mapping: z.object({
    invoiceNumber: z.string().min(1),
    customerName: z.string().min(1),
    customerVat: z.string().optional(),
    customerPhone: z.string().optional(),
    issueDate: z.string().min(1),
    dueDate: z.string().min(1),
    total: z.string().min(1),
    paidAmount: z.string().optional(),
    currency: z.string().optional(),
  }),
});

/** Downloads official UTF-8 BOM CSV template compatible with Arabic Excel. */
export async function GET() {
  const template = buildOfficialCsvTemplate();
  return new NextResponse(template, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="hassil_invoices_template.csv"',
    },
  });
}

/** Validates uploaded CSV rows in Dry-run mode against real org dedupe fingerprints. */
export async function POST(request: Request) {
  const auth = await requireOrgContext("collection:write");
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json().catch(() => null);
  const parsed = dryRunRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "صيغة الطلب أو ربط الأعمدة غير مكتمل", details: parsed.error.flatten() },
      { status: 400 },
    );
  }

  try {
    const { headers, rows } = parseCsvText(parsed.data.csvText);
    const { data: existing } = await auth.ctx.supabase
      .from("invoices")
      .select("dedupe_fingerprint")
      .eq("org_id", auth.ctx.orgId)
      .not("dedupe_fingerprint", "is", null);

    const existingFingerprints = new Set(
      (existing ?? []).map((i) => i.dedupe_fingerprint!).filter(Boolean),
    );

    const summary = runCsvDryRun({
      rawRows: rows,
      mapping: parsed.data.mapping,
      existingFingerprints,
    });

    return NextResponse.json({ headers, summary });
  } catch (err) {
    const message = err instanceof Error ? err.message : "CSV parsing error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

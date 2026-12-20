import { computeInvoiceDedupeFingerprint, normalizeArabicName, normalizeSaudiPhoneE164 } from "./calculations";

export const MAX_CSV_ROWS_V1 = 20_000;
export const MAX_CSV_BYTES_V1 = 10 * 1024 * 1024; // 10 MB

export interface CsvColumnMapping {
  invoiceNumber: string;
  customerName: string;
  customerVat?: string;
  customerPhone?: string;
  issueDate: string;
  dueDate: string;
  total: string;
  paidAmount?: string;
  currency?: string;
}

export interface CsvDryRunRow {
  rowNumber: number;
  status: "new" | "duplicate_in_file" | "duplicate_existing" | "rejected";
  errors: string[];
  normalized?: {
    invoiceNumber: string;
    customerName: string;
    normalizedCustomerName: string;
    customerVat: string | null;
    phoneE164: string | null;
    issueDate: string;
    dueDate: string;
    total: number;
    paidAmount: number;
    currency: string;
    dedupeFingerprint: string;
  };
}

export interface CsvDryRunSummary {
  totalRows: number;
  newCount: number;
  duplicateCount: number;
  rejectedCount: number;
  rows: CsvDryRunRow[];
}

/** Parses RFC-4180 style CSV text safely, stripping UTF-8 BOM if present. */
export function parseCsvText(rawText: string): { headers: string[]; rows: Record<string, string>[] } {
  const clean = rawText.replace(/^\uFEFF/, "");
  const lines: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField.trim());
      currentField = "";
    } else if (ch === "\r" && next === "\n") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) lines.push(currentRow);
      currentRow = [];
      currentField = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== "")) lines.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (currentField !== "" || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== "")) lines.push(currentRow);
  }

  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0];
  const rows = lines.slice(1).map((vals) => {
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = vals[idx] ?? "";
    });
    return record;
  });

  return { headers, rows };
}

function normalizeIsoDate(raw: string): string | null {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // Support DD/MM/YYYY common in Saudi Excel exports
  const dmy = trimmed.match(/^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, "0");
    const month = dmy[2].padStart(2, "0");
    return `${dmy[3]}-${month}-${day}`;
  }
  return null;
}

/** Validates CSV rows in Dry-run mode before writing to the database. */
export function runCsvDryRun(params: {
  rawRows: Record<string, string>[];
  mapping: CsvColumnMapping;
  existingFingerprints: Set<string>;
}): CsvDryRunSummary {
  if (params.rawRows.length > MAX_CSV_ROWS_V1) {
    throw new Error(`CSV exceeds maximum V1 limit of ${MAX_CSV_ROWS_V1} rows`);
  }

  const seenInFile = new Set<string>();
  const rows: CsvDryRunRow[] = [];
  let newCount = 0;
  let duplicateCount = 0;
  let rejectedCount = 0;

  params.rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // 1-based accounting for header row
    const errors: string[] = [];

    const invoiceNumber = (raw[params.mapping.invoiceNumber] ?? "").trim();
    const customerName = (raw[params.mapping.customerName] ?? "").trim();
    const customerVat = params.mapping.customerVat ? (raw[params.mapping.customerVat] ?? "").trim() || null : null;
    const phoneRaw = params.mapping.customerPhone ? (raw[params.mapping.customerPhone] ?? "").trim() : "";
    const issueDate = normalizeIsoDate(raw[params.mapping.issueDate] ?? "");
    const dueDate = normalizeIsoDate(raw[params.mapping.dueDate] ?? "");
    const total = Number((raw[params.mapping.total] ?? "").replace(/,/g, ""));
    const paidAmount = params.mapping.paidAmount
      ? Number(((raw[params.mapping.paidAmount] ?? "0") || "0").replace(/,/g, ""))
      : 0;
    const currency = params.mapping.currency
      ? (raw[params.mapping.currency] ?? "SAR").trim().toUpperCase() || "SAR"
      : "SAR";

    if (!invoiceNumber) errors.push("رقم الفاتورة مفقود / Missing invoice number");
    if (!customerName) errors.push("اسم العميل مفقود / Missing customer name");
    if (!issueDate) errors.push("تاريخ الإصدار غير صالح (YYYY-MM-DD أو DD/MM/YYYY)");
    if (!dueDate) errors.push("تاريخ الاستحقاق غير صالح");
    if (!Number.isFinite(total) || total <= 0) errors.push("إجمالي الفاتورة يجب أن يكون أكبر من صفر");
    if (!Number.isFinite(paidAmount) || paidAmount < 0 || paidAmount > total) {
      errors.push("المبلغ المدفوع غير صالح");
    }

    if (errors.length > 0) {
      rejectedCount += 1;
      rows.push({ rowNumber, status: "rejected", errors });
      return;
    }

    const dedupeFingerprint = computeInvoiceDedupeFingerprint({
      customerTaxId: customerVat,
      invoiceNumber,
      issueDate: issueDate!,
      total,
    });

    if (seenInFile.has(dedupeFingerprint)) {
      duplicateCount += 1;
      rows.push({
        rowNumber,
        status: "duplicate_in_file",
        errors: ["فاتورة مكررة داخل نفس الملف"],
      });
      return;
    }

    seenInFile.add(dedupeFingerprint);

    if (params.existingFingerprints.has(dedupeFingerprint)) {
      duplicateCount += 1;
      rows.push({
        rowNumber,
        status: "duplicate_existing",
        errors: ["تطابق مع فاتورة مسجلة مسبقاً (ربما مكررة)"],
      });
      return;
    }

    newCount += 1;
    rows.push({
      rowNumber,
      status: "new",
      errors: [],
      normalized: {
        invoiceNumber,
        customerName,
        normalizedCustomerName: normalizeArabicName(customerName),
        customerVat,
        phoneE164: phoneRaw ? normalizeSaudiPhoneE164(phoneRaw) : null,
        issueDate: issueDate!,
        dueDate: dueDate!,
        total,
        paidAmount,
        currency,
        dedupeFingerprint,
      },
    });
  });

  return {
    totalRows: params.rawRows.length,
    newCount,
    duplicateCount,
    rejectedCount,
    rows,
  };
}

/** Generates a UTF-8 BOM CSV template compatible with Arabic Excel. */
export function buildOfficialCsvTemplate(): string {
  const header = "invoice_number,customer_name,customer_vat,customer_phone,issue_date,due_date,total,paid_amount,currency";
  const sample = 'INV-2026-1001,"شركة المدار للصيانة",300123456700003,+966501234567,2026-11-01,2026-12-01,45000.00,0,SAR';
  return `\uFEFF${header}\r\n${sample}\r\n`;
}

import type {
  CanonicalCustomer,
  CanonicalInvoice,
  CanonicalPayment,
  ConnectorAdapter,
  PaginatedResult,
} from "./interface";

const WAFEQ_API_BASE = "https://api.wafeq.com/v1";

function mapWafeqStatus(rawStatus: string): CanonicalInvoice["status"] {
  const s = rawStatus.toLowerCase();
  if (s === "paid") return "paid";
  if (s === "partially_paid" || s === "partial") return "partially_paid";
  if (s === "void" || s === "cancelled") return "void";
  return "open";
}

export function mapWafeqCustomer(raw: Record<string, unknown>): CanonicalCustomer {
  return {
    externalId: String(raw.id ?? ""),
    legalName: String(raw.name ?? "Unknown Customer"),
    taxNumber: raw.tax_registration_number ? String(raw.tax_registration_number) : null,
    email: raw.email ? String(raw.email) : null,
    phoneRaw: raw.phone ? String(raw.phone) : null,
    defaultTermsDays: 30,
    rawPayload: raw,
  };
}

export function mapWafeqInvoice(raw: Record<string, unknown>): CanonicalInvoice {
  const total = Number(raw.amount ?? raw.total ?? 0);
  const amountPaid = Number(raw.amount_paid ?? 0);
  return {
    externalId: String(raw.id ?? ""),
    externalNumber: String(raw.invoice_number ?? ""),
    customerExternalId: String(raw.contact ?? raw.contact_id ?? ""),
    customerNameSnapshot: String(raw.contact_name ?? ""),
    issueDate: String(raw.invoice_date ?? ""),
    dueDate: String(raw.invoice_due_date ?? raw.invoice_date ?? ""),
    currency: String(raw.currency ?? "SAR"),
    subtotal: Number(raw.subtotal ?? total),
    taxTotal: Number(raw.tax_amount ?? 0),
    total,
    paidAmount: amountPaid,
    creditedAmount: Number(raw.credit_amount ?? 0),
    status: mapWafeqStatus(String(raw.status ?? "open")),
    poNumber: raw.reference ? String(raw.reference) : null,
    sourceUpdatedAt: raw.modified_at ? String(raw.modified_at) : null,
    rawPayload: raw,
  };
}

export function mapWafeqPayment(raw: Record<string, unknown>): CanonicalPayment {
  const invoicePayments = Array.isArray(raw.invoice_payments) ? raw.invoice_payments : [];
  return {
    externalId: String(raw.id ?? ""),
    customerExternalId: String(raw.contact ?? ""),
    amount: Number(raw.amount ?? 0),
    paymentDate: String(raw.date ?? ""),
    method: String(raw.payment_method ?? "bank_transfer"),
    referenceNo: raw.reference ? String(raw.reference) : null,
    allocations: invoicePayments.map((ip: Record<string, unknown>) => ({
      invoiceExternalId: String(ip.invoice ?? ""),
      allocatedAmount: Number(ip.amount ?? 0),
    })),
    rawPayload: raw,
  };
}

/**
 * Wafeq Accounting Adapter (api.wafeq.com/v1).
 * Standard REST API uses polling (60 req/min limit) since general webhooks are limited.
 */
export class WafeqAdapter implements ConnectorAdapter {
  readonly capabilities = {
    id: "wafeq" as const,
    supportsOAuth: true,
    supportsWebhooks: false,
    supportsIncrementalSync: true,
    rateLimitPerMinute: 60,
  };

  private buildHeaders(credentials: Record<string, unknown>): Record<string, string> {
    if (credentials.api_key) {
      return { Authorization: `Api-Key ${String(credentials.api_key)}` };
    }
    return { Authorization: `Bearer ${String(credentials.access_token ?? "")}` };
  }

  private async fetchWafeqPage(
    credentials: Record<string, unknown>,
    path: string,
    page: number,
  ): Promise<Record<string, unknown>> {
    const res = await fetch(`${WAFEQ_API_BASE}${path}?page=${page}`, {
      headers: this.buildHeaders(credentials),
    });
    if (!res.ok) throw new Error(`Wafeq API error (${path}): ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  }

  async listCustomers(
    credentials: Record<string, unknown>,
    options: { since?: string; cursor?: string | null },
  ): Promise<PaginatedResult<CanonicalCustomer>> {
    const page = Number(options.cursor ?? "1");
    const json = await this.fetchWafeqPage(credentials, "/contacts/", page);
    const results = (Array.isArray(json.results) ? json.results : []).map((r) =>
      mapWafeqCustomer(r as Record<string, unknown>),
    );
    return { items: results, nextCursor: json.next ? String(page + 1) : null };
  }

  async listInvoices(
    credentials: Record<string, unknown>,
    options: { since?: string; cursor?: string | null },
  ): Promise<PaginatedResult<CanonicalInvoice>> {
    const page = Number(options.cursor ?? "1");
    const json = await this.fetchWafeqPage(credentials, "/invoices/", page);
    const results = (Array.isArray(json.results) ? json.results : []).map((r) =>
      mapWafeqInvoice(r as Record<string, unknown>),
    );
    return { items: results, nextCursor: json.next ? String(page + 1) : null };
  }

  async listPayments(
    credentials: Record<string, unknown>,
    options: { since?: string; cursor?: string | null },
  ): Promise<PaginatedResult<CanonicalPayment>> {
    const page = Number(options.cursor ?? "1");
    const json = await this.fetchWafeqPage(credentials, "/payments/", page);
    const results = (Array.isArray(json.results) ? json.results : []).map((r) =>
      mapWafeqPayment(r as Record<string, unknown>),
    );
    return { items: results, nextCursor: json.next ? String(page + 1) : null };
  }
}

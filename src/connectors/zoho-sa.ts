import crypto from "node:crypto";
import type {
  CanonicalCustomer,
  CanonicalInvoice,
  CanonicalPayment,
  ConnectorAdapter,
  PaginatedResult,
} from "./interface";

const ZOHO_AUTH_BASE = "https://accounts.zoho.sa/oauth/v2";
const ZOHO_API_BASE = "https://www.zohoapis.sa/books/v3";

function mapZohoStatus(rawStatus: string): CanonicalInvoice["status"] {
  const s = rawStatus.toLowerCase();
  if (s === "paid") return "paid";
  if (s === "partially_paid") return "partially_paid";
  if (s === "void") return "void";
  if (s === "written_off") return "written_off";
  return "open";
}

export function mapZohoCustomer(raw: Record<string, unknown>): CanonicalCustomer {
  return {
    externalId: String(raw.contact_id ?? ""),
    legalName: String(raw.company_name || raw.contact_name || "Unknown Customer"),
    taxNumber: raw.tax_reg_no ? String(raw.tax_reg_no) : null,
    email: raw.email ? String(raw.email) : null,
    phoneRaw: raw.mobile ? String(raw.mobile) : raw.phone ? String(raw.phone) : null,
    defaultTermsDays: Number(raw.payment_terms ?? 30),
    rawPayload: raw,
  };
}

export function mapZohoInvoice(raw: Record<string, unknown>): CanonicalInvoice {
  const total = Number(raw.total ?? 0);
  const balance = Number(raw.balance ?? total);
  const paidAmount = Math.max(Math.round((total - balance) * 100) / 100, 0);
  return {
    externalId: String(raw.invoice_id ?? ""),
    externalNumber: String(raw.invoice_number ?? ""),
    customerExternalId: String(raw.customer_id ?? ""),
    customerNameSnapshot: String(raw.customer_name ?? ""),
    customerVatSnapshot: raw.tax_reg_no ? String(raw.tax_reg_no) : null,
    issueDate: String(raw.date ?? ""),
    dueDate: String(raw.due_date ?? raw.date ?? ""),
    currency: String(raw.currency_code ?? "SAR"),
    subtotal: Number(raw.sub_total ?? total),
    taxTotal: Number(raw.tax_total ?? 0),
    total,
    paidAmount,
    creditedAmount: Number(raw.credits_applied ?? 0),
    status: mapZohoStatus(String(raw.status ?? "open")),
    poNumber: raw.reference_number ? String(raw.reference_number) : null,
    zatcaUuid: raw.einvoice_uuid ? String(raw.einvoice_uuid) : null,
    sourceUpdatedAt: raw.last_modified_time ? String(raw.last_modified_time) : null,
    rawPayload: raw,
  };
}

export function mapZohoPayment(raw: Record<string, unknown>): CanonicalPayment {
  const invoices = Array.isArray(raw.invoices) ? raw.invoices : [];
  return {
    externalId: String(raw.payment_id ?? ""),
    customerExternalId: String(raw.customer_id ?? ""),
    amount: Number(raw.amount ?? 0),
    paymentDate: String(raw.date ?? ""),
    method: String(raw.payment_mode ?? "bank_transfer"),
    referenceNo: raw.reference_number ? String(raw.reference_number) : null,
    allocations: invoices.map((inv: Record<string, unknown>) => ({
      invoiceExternalId: String(inv.invoice_id ?? ""),
      allocatedAmount: Number(inv.amount_applied ?? 0),
    })),
    rawPayload: raw,
  };
}

/**
 * Zoho Books Saudi Arabia Adapter (zohoapis.sa / accounts.zoho.sa).
 * Read-only scopes strictly enforced.
 */
export class ZohoBooksSaAdapter implements ConnectorAdapter {
  readonly capabilities = {
    id: "zoho_sa" as const,
    supportsOAuth: true,
    supportsWebhooks: true,
    supportsIncrementalSync: true,
    rateLimitPerMinute: 100,
  };

  authorizeUrl(state: string, redirectUri: string): string {
    const clientId = process.env.ZOHO_SA_CLIENT_ID ?? "";
    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      scope: "ZohoBooks.invoices.READ,ZohoBooks.contacts.READ,ZohoBooks.customerpayments.READ",
      redirect_uri: redirectUri,
      access_type: "offline",
      state,
      prompt: "consent",
    });
    return `${ZOHO_AUTH_BASE}/auth?${params.toString()}`;
  }

  async exchangeCode(code: string, redirectUri: string): Promise<Record<string, unknown>> {
    const res = await fetch(`${ZOHO_AUTH_BASE}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: process.env.ZOHO_SA_CLIENT_ID ?? "",
        client_secret: process.env.ZOHO_SA_CLIENT_SECRET ?? "",
        redirect_uri: redirectUri,
        code,
      }),
    });
    if (!res.ok) throw new Error(`Zoho OAuth token exchange failed: ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  }

  async refreshToken(credentials: Record<string, unknown>): Promise<Record<string, unknown>> {
    const res = await fetch(`${ZOHO_AUTH_BASE}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: process.env.ZOHO_SA_CLIENT_ID ?? "",
        client_secret: process.env.ZOHO_SA_CLIENT_SECRET ?? "",
        refresh_token: String(credentials.refresh_token ?? ""),
      }),
    });
    if (!res.ok) throw new Error(`Zoho token refresh failed: ${res.status}`);
    const refreshed = (await res.json()) as Record<string, unknown>;
    return { ...credentials, ...refreshed };
  }

  private async fetchZohoPage(
    credentials: Record<string, unknown>,
    path: string,
    page: number,
    since?: string,
  ): Promise<Record<string, unknown>> {
    const params = new URLSearchParams({
      organization_id: String(credentials.organization_id ?? ""),
      page: String(page),
      per_page: "200",
    });
    if (since) params.set("last_modified_time", since);

    const res = await fetch(`${ZOHO_API_BASE}${path}?${params.toString()}`, {
      headers: { Authorization: `Zoho-oauthtoken ${String(credentials.access_token ?? "")}` },
    });
    if (!res.ok) throw new Error(`Zoho API error (${path}): ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  }

  async listCustomers(
    credentials: Record<string, unknown>,
    options: { since?: string; cursor?: string | null },
  ): Promise<PaginatedResult<CanonicalCustomer>> {
    const page = Number(options.cursor ?? "1");
    const json = await this.fetchZohoPage(credentials, "/contacts", page, options.since);
    const items = (Array.isArray(json.contacts) ? json.contacts : []).map((r) =>
      mapZohoCustomer(r as Record<string, unknown>),
    );
    const hasMore = Boolean((json.page_context as { has_more_page?: boolean } | undefined)?.has_more_page);
    return { items, nextCursor: hasMore ? String(page + 1) : null };
  }

  async listInvoices(
    credentials: Record<string, unknown>,
    options: { since?: string; cursor?: string | null },
  ): Promise<PaginatedResult<CanonicalInvoice>> {
    const page = Number(options.cursor ?? "1");
    const json = await this.fetchZohoPage(credentials, "/invoices", page, options.since);
    const items = (Array.isArray(json.invoices) ? json.invoices : []).map((r) =>
      mapZohoInvoice(r as Record<string, unknown>),
    );
    const hasMore = Boolean((json.page_context as { has_more_page?: boolean } | undefined)?.has_more_page);
    return { items, nextCursor: hasMore ? String(page + 1) : null };
  }

  async listPayments(
    credentials: Record<string, unknown>,
    options: { since?: string; cursor?: string | null },
  ): Promise<PaginatedResult<CanonicalPayment>> {
    const page = Number(options.cursor ?? "1");
    const json = await this.fetchZohoPage(credentials, "/customerpayments", page, options.since);
    const items = (Array.isArray(json.customerpayments) ? json.customerpayments : []).map((r) =>
      mapZohoPayment(r as Record<string, unknown>),
    );
    const hasMore = Boolean((json.page_context as { has_more_page?: boolean } | undefined)?.has_more_page);
    return { items, nextCursor: hasMore ? String(page + 1) : null };
  }

  verifyWebhook(
    headers: Record<string, string | undefined>,
    rawBody: string,
    secret: string,
  ): boolean {
    const signature = headers["x-zoho-webhook-signature"] ?? headers["X-Zoho-Webhook-Signature"];
    if (!signature || !secret) return false;
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const a = Buffer.from(signature, "utf8");
    const b = Buffer.from(expected, "utf8");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
}

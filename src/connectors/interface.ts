export type ConnectorId =
  | "csv"
  | "zoho_sa"
  | "wafeq"
  | "qoyod"
  | "daftra"
  | "custom_api"
  | "salla"
  | "zid";

export interface ConnectorCapabilities {
  id: ConnectorId;
  supportsOAuth: boolean;
  supportsWebhooks: boolean;
  supportsIncrementalSync: boolean;
  rateLimitPerMinute: number | null;
}

export interface CanonicalCustomer {
  externalId: string;
  legalName: string;
  taxNumber?: string | null;
  crNumber?: string | null;
  email?: string | null;
  phoneRaw?: string | null;
  defaultTermsDays?: number;
  rawPayload: Record<string, unknown>;
}

export interface CanonicalInvoice {
  externalId: string;
  externalNumber: string;
  customerExternalId: string;
  customerNameSnapshot: string;
  customerVatSnapshot?: string | null;
  issueDate: string; // YYYY-MM-DD
  dueDate: string;   // YYYY-MM-DD
  currency: string;
  subtotal: number;
  taxTotal: number;
  total: number;
  paidAmount: number;
  creditedAmount: number;
  status: "open" | "partially_paid" | "paid" | "void" | "written_off";
  poNumber?: string | null;
  zatcaUuid?: string | null;
  sourceUpdatedAt?: string | null;
  rawPayload: Record<string, unknown>;
}

export interface CanonicalPayment {
  externalId: string;
  customerExternalId: string;
  amount: number;
  paymentDate: string;
  method: string;
  referenceNo?: string | null;
  allocations: Array<{ invoiceExternalId: string; allocatedAmount: number }>;
  rawPayload: Record<string, unknown>;
}

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
}

/**
 * Standard Adapter Interface (Section 5.3).
 * Adding a new accounting/e-commerce integration requires only implementing this interface
 * and registering metadata in `connectors` — without altering core SQL tables.
 */
export interface ConnectorAdapter {
  readonly capabilities: ConnectorCapabilities;

  authorizeUrl?(state: string, redirectUri: string): string;
  exchangeCode?(code: string, redirectUri: string): Promise<Record<string, unknown>>;
  refreshToken?(credentials: Record<string, unknown>): Promise<Record<string, unknown>>;

  listCustomers(
    credentials: Record<string, unknown>,
    options: { since?: string; cursor?: string | null },
  ): Promise<PaginatedResult<CanonicalCustomer>>;

  listInvoices(
    credentials: Record<string, unknown>,
    options: { since?: string; cursor?: string | null },
  ): Promise<PaginatedResult<CanonicalInvoice>>;

  listPayments(
    credentials: Record<string, unknown>,
    options: { since?: string; cursor?: string | null },
  ): Promise<PaginatedResult<CanonicalPayment>>;

  verifyWebhook?(
    headers: Record<string, string | undefined>,
    rawBody: string,
    secret: string,
  ): boolean;
}

import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { getConnectorAdapter, listImplementedConnectors } from "@/connectors/registry";
import { mapWafeqCustomer, mapWafeqInvoice, mapWafeqPayment } from "@/connectors/wafeq";
import {
  mapZohoCustomer,
  mapZohoInvoice,
  mapZohoPayment,
  ZohoBooksSaAdapter,
} from "@/connectors/zoho-sa";

describe("Connector Adapters (Canonical Mapping & Webhook Security)", () => {
  it("registers implemented Saudi adapters cleanly", () => {
    expect(listImplementedConnectors()).toContain("zoho_sa");
    expect(listImplementedConnectors()).toContain("wafeq");
    expect(getConnectorAdapter("zoho_sa")?.capabilities.supportsOAuth).toBe(true);
    expect(getConnectorAdapter("wafeq")?.capabilities.rateLimitPerMinute).toBe(60);
    expect(getConnectorAdapter("salla")).toBeNull(); // Deferred to V2
  });

  it("maps Zoho Books SA payloads into Canonical format", () => {
    const cust = mapZohoCustomer({
      contact_id: "zc-1",
      company_name: "شركة المدار",
      tax_reg_no: "300123456700003",
      mobile: "0501234567",
      payment_terms: 45,
    });
    expect(cust.externalId).toBe("zc-1");
    expect(cust.taxNumber).toBe("300123456700003");
    expect(cust.defaultTermsDays).toBe(45);

    const inv = mapZohoInvoice({
      invoice_id: "zi-1",
      invoice_number: "INV-900",
      customer_id: "zc-1",
      customer_name: "شركة المدار",
      date: "2026-11-01",
      due_date: "2026-12-01",
      total: 1000,
      balance: 400,
      status: "partially_paid",
      currency_code: "SAR",
      einvoice_uuid: "uuid-zatca-123",
    });
    expect(inv.paidAmount).toBe(600);
    expect(inv.status).toBe("partially_paid");
    expect(inv.zatcaUuid).toBe("uuid-zatca-123");

    const pay = mapZohoPayment({
      payment_id: "zp-1",
      customer_id: "zc-1",
      amount: 600,
      date: "2026-11-20",
      invoices: [{ invoice_id: "zi-1", amount_applied: 600 }],
    });
    expect(pay.allocations).toEqual([{ invoiceExternalId: "zi-1", allocatedAmount: 600 }]);
  });

  it("verifies Zoho webhook HMAC-SHA256 signature safely", () => {
    const adapter = new ZohoBooksSaAdapter();
    const rawBody = JSON.stringify({ event: "invoice.updated", id: "zi-1" });
    const secret = "whsec_test_123";
    const validSig = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");

    expect(adapter.verifyWebhook({ "x-zoho-webhook-signature": validSig }, rawBody, secret)).toBe(true);
    expect(adapter.verifyWebhook({ "x-zoho-webhook-signature": "bad_sig" }, rawBody, secret)).toBe(false);
  });

  it("maps Wafeq payloads into Canonical format", () => {
    const cust = mapWafeqCustomer({ id: "wc-1", name: "مؤسسة روافد", tax_registration_number: "300999" });
    expect(cust.externalId).toBe("wc-1");

    const inv = mapWafeqInvoice({
      id: "wi-1",
      invoice_number: "WF-10",
      contact: "wc-1",
      contact_name: "مؤسسة روافد",
      invoice_date: "2026-12-01",
      invoice_due_date: "2026-12-31",
      amount: 2500,
      amount_paid: 500,
      status: "partial",
    });
    expect(inv.status).toBe("partially_paid");
    expect(inv.total).toBe(2500);
    expect(inv.paidAmount).toBe(500);

    const pay = mapWafeqPayment({
      id: "wp-1",
      contact: "wc-1",
      amount: 500,
      date: "2026-12-10",
      invoice_payments: [{ invoice: "wi-1", amount: 500 }],
    });
    expect(pay.allocations[0]).toEqual({ invoiceExternalId: "wi-1", allocatedAmount: 500 });
  });
});

import crypto from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";
import { encryptConnectorSecret, decryptConnectorSecret } from "@/lib/security/envelope-crypto";
import { evaluateNumericQuota, resolveEffectiveSubscriptionStatus } from "@/lib/security/entitlements";
import { hasPermission, isFeatureEnabledForPlan } from "@/lib/security/rbac";

describe("HASSIL RBAC, Entitlements & Envelope Encryption", () => {
  const originalKek = process.env.HASSIL_MASTER_KEK;

  afterEach(() => {
    process.env.HASSIL_MASTER_KEK = originalKek;
  });

  it("enforces exact 5-role RBAC permission matrix from Section 4.2", () => {
    expect(hasPermission("owner", "billing:manage")).toBe(true);
    expect(hasPermission("finance_manager", "billing:manage")).toBe(false);
    expect(hasPermission("finance_manager", "audit:view")).toBe(true);
    expect(hasPermission("collector", "collection:write")).toBe(true);
    expect(hasPermission("collector", "data:export")).toBe(false);
    expect(hasPermission("accountant", "data:export")).toBe(true);
    expect(hasPermission("accountant", "reminders:send")).toBe(false);
    expect(hasPermission("viewer", "reports:view_all")).toBe(true);
    expect(hasPermission("viewer", "data:export")).toBe(false);
  });

  it("enforces server-side plan entitlements and locks out restricted/canceled subscriptions", () => {
    expect(isFeatureEnabledForPlan("starter", "active", "promises")).toBe(false);
    expect(isFeatureEnabledForPlan("growth", "trialing", "promises")).toBe(true);
    expect(isFeatureEnabledForPlan("growth", "active", "partial_disputes")).toBe(false);
    expect(isFeatureEnabledForPlan("business", "active", "partial_disputes")).toBe(true);
    expect(isFeatureEnabledForPlan("business", "restricted", "partial_disputes")).toBe(false);
    expect(isFeatureEnabledForPlan("enterprise", "active", "accounting_firm_mode")).toBe(true);
  });

  it("enforces numeric plan quotas and blocks restricted/canceled subscriptions", () => {
    expect(evaluateNumericQuota({ current: 99, adding: 1, limit: 100, status: "active" })).toBe(true);
    expect(evaluateNumericQuota({ current: 100, adding: 1, limit: 100, status: "active" })).toBe(false);
    expect(evaluateNumericQuota({ current: 248, adding: 5, limit: 250, status: "trialing" })).toBe(false);
    expect(evaluateNumericQuota({ current: 0, adding: 1, limit: 100, status: "restricted" })).toBe(false);
    expect(evaluateNumericQuota({ current: 0, adding: 1, limit: 100, status: "canceled" })).toBe(false);
  });

  it("auto-restricts expired 7-day trials and expired active periods on the server", () => {
    const nowMs = Date.parse("2026-12-20T12:00:00Z");
    expect(
      resolveEffectiveSubscriptionStatus({
        status: "trialing",
        trialEndsAt: "2026-12-27T12:00:00Z",
        currentPeriodEnd: null,
        nowMs,
      }),
    ).toBe("trialing");
    expect(
      resolveEffectiveSubscriptionStatus({
        status: "trialing",
        trialEndsAt: "2026-12-19T12:00:00Z",
        currentPeriodEnd: null,
        nowMs,
      }),
    ).toBe("restricted");
    expect(
      resolveEffectiveSubscriptionStatus({
        status: "active",
        trialEndsAt: null,
        currentPeriodEnd: "2026-12-01T00:00:00Z",
        nowMs,
      }),
    ).toBe("restricted");
  });

  it("encrypts and decrypts connector OAuth secrets via envelope encryption", () => {
    process.env.HASSIL_MASTER_KEK = crypto.randomBytes(32).toString("base64");
    const secret = { access_token: "zoho_secret_token", refresh_token: "refresh_123" };
    const encrypted = encryptConnectorSecret(secret);

    expect(encrypted.encryptedBlob).not.toContain("zoho_secret_token");
    expect(encrypted.wrappedDek).toBeTruthy();

    const decrypted = decryptConnectorSecret<typeof secret>(encrypted);
    expect(decrypted).toEqual(secret);
  });
});

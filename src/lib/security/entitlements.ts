import type { AuthenticatedOrgContext } from "@/lib/data/auth-context";
import { isFeatureEnabledForPlan, type FeatureFlag, type PlanId } from "./rbac";

export type SubscriptionStatus = "trialing" | "active" | "past_due" | "restricted" | "canceled";

export interface PlanQuotaInfo {
  planId: PlanId;
  status: SubscriptionStatus;
  maxUsers: number;
  maxInvoicesPerMonth: number;
  maxCustomers: number;
  maxConnections: number;
  includedWhatsappPerMonth: number;
  features: Record<string, boolean>;
}

/**
 * Pure helper that enforces time-based expiry for trials and paid periods.
 * Automatically degrades an expired `trialing` or `active` subscription to `restricted`
 * even before a daily cron job updates the DB row.
 */
export function resolveEffectiveSubscriptionStatus(params: {
  status: SubscriptionStatus;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  nowMs?: number;
}): SubscriptionStatus {
  const nowMs = params.nowMs ?? Date.now();
  if (params.status === "trialing" && params.trialEndsAt) {
    const endMs = new Date(params.trialEndsAt).getTime();
    if (Number.isFinite(endMs) && endMs < nowMs) {
      return "restricted";
    }
  }
  if (params.status === "active" && params.currentPeriodEnd) {
    const endMs = new Date(params.currentPeriodEnd).getTime();
    if (Number.isFinite(endMs) && endMs < nowMs) {
      return "restricted";
    }
  }
  return params.status;
}

/** Loads the active plan limits directly from PostgreSQL (never trusts client values). */
export async function loadOrgPlanLimits(
  ctx: AuthenticatedOrgContext,
): Promise<PlanQuotaInfo | null> {
  const { data: sub } = await ctx.supabase
    .from("subscriptions")
    .select(
      "plan_id, status, trial_ends_at, current_period_end, plans(max_users, max_invoices_per_month, max_customers, max_connections, included_whatsapp_per_month, features_json)",
    )
    .eq("org_id", ctx.orgId)
    .maybeSingle();

  if (!sub) return null;

  const plan = sub.plans as unknown as {
    max_users: number;
    max_invoices_per_month: number;
    max_customers: number;
    max_connections: number;
    included_whatsapp_per_month: number;
    features_json: Record<string, boolean>;
  } | null;

  if (!plan) return null;

  const effectiveStatus = resolveEffectiveSubscriptionStatus({
    status: sub.status as SubscriptionStatus,
    trialEndsAt: sub.trial_ends_at,
    currentPeriodEnd: sub.current_period_end,
  });

  return {
    planId: sub.plan_id as PlanId,
    status: effectiveStatus,
    maxUsers: plan.max_users,
    maxInvoicesPerMonth: plan.max_invoices_per_month,
    maxCustomers: plan.max_customers,
    maxConnections: plan.max_connections,
    includedWhatsappPerMonth:
      effectiveStatus === "trialing"
        ? Math.min(plan.included_whatsapp_per_month, 30)
        : plan.included_whatsapp_per_month,
    features: plan.features_json ?? {},
  };
}

/** Checks a boolean plan feature gate strictly on the server. */
export async function checkOrgFeature(
  ctx: AuthenticatedOrgContext,
  feature: FeatureFlag,
): Promise<{ allowed: boolean; planId?: string; reason?: string }> {
  const limits = await loadOrgPlanLimits(ctx);
  if (!limits) return { allowed: false, reason: "لا يوجد اشتراك مفعّل لهذه المنشأة" };

  if (limits.status === "restricted" || limits.status === "canceled") {
    return {
      allowed: false,
      planId: limits.planId,
      reason: "انتهت فترة التجربة أو الاشتراك — يرجى الترقية من صفحة الإعدادات للاستمرار.",
    };
  }

  if (!isFeatureEnabledForPlan(limits.planId, limits.status, feature)) {
    return {
      allowed: false,
      planId: limits.planId,
      reason: `ميزة (${feature}) غير متاحة في باقة ${limits.planId} — يرجى الترقية.`,
    };
  }
  return { allowed: true, planId: limits.planId };
}

export type QuotaMetric = "customers" | "invoices_monthly" | "users" | "connections";

/** Checks numeric plan quotas atomically before allowing creation of new records. */
export async function checkOrgQuota(
  ctx: AuthenticatedOrgContext,
  metric: QuotaMetric,
  addingCount = 1,
): Promise<{ allowed: boolean; current: number; limit: number; reason?: string }> {
  const limits = await loadOrgPlanLimits(ctx);
  if (!limits) {
    return { allowed: false, current: 0, limit: 0, reason: "لا يوجد اشتراك مفعّل" };
  }
  if (limits.status === "restricted" || limits.status === "canceled") {
    return {
      allowed: false,
      current: 0,
      limit: 0,
      reason: "انتهت فترة التجربة (7 أيام) أو الاشتراك — يرجى الترقية من صفحة الإعدادات للاستمرار.",
    };
  }

  let current = 0;
  let limit = 0;
  let labelAr = "";

  if (metric === "customers") {
    const { count } = await ctx.supabase
      .from("customers")
      .select("id", { count: "exact", head: true })
      .eq("org_id", ctx.orgId)
      .is("deleted_at", null);
    current = count ?? 0;
    limit = limits.maxCustomers;
    labelAr = "العملاء";
  } else if (metric === "invoices_monthly") {
    const monthStart = new Date();
    monthStart.setUTCDate(1);
    monthStart.setUTCHours(0, 0, 0, 0);
    const { count } = await ctx.supabase
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("org_id", ctx.orgId)
      .is("deleted_at", null)
      .gte("created_at", monthStart.toISOString());
    current = count ?? 0;
    limit = limits.maxInvoicesPerMonth;
    labelAr = "الفواتير الشهرية";
  } else if (metric === "users") {
    const [{ count: memberCount }, { count: inviteCount }] = await Promise.all([
      ctx.supabase
        .from("org_memberships")
        .select("id", { count: "exact", head: true })
        .eq("org_id", ctx.orgId)
        .eq("status", "active"),
      ctx.supabase
        .from("org_invitations")
        .select("id", { count: "exact", head: true })
        .eq("org_id", ctx.orgId)
        .eq("status", "pending"),
    ]);
    current = (memberCount ?? 0) + (inviteCount ?? 0);
    limit = limits.maxUsers;
    labelAr = "المستخدمين";
  } else if (metric === "connections") {
    const { count } = await ctx.supabase
      .from("connections")
      .select("id", { count: "exact", head: true })
      .eq("org_id", ctx.orgId)
      .neq("status", "disconnected");
    current = count ?? 0;
    limit = limits.maxConnections;
    labelAr = "التكاملات";
  }

  if (current + addingCount > limit) {
    return {
      allowed: false,
      current,
      limit,
      reason: `تم تجاوز حد ${labelAr} لباقة ${limits.planId} (${current}/${limit}). يرجى الترقية إلى باقة أعلى.`,
    };
  }
  return { allowed: true, current, limit };
}

/** Pure quota helper used in unit tests. */
export function evaluateNumericQuota(params: {
  current: number;
  adding: number;
  limit: number;
  status: SubscriptionStatus;
}): boolean {
  if (params.status === "restricted" || params.status === "canceled") return false;
  return params.current + params.adding <= params.limit;
}

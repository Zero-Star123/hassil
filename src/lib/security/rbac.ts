export type OrgRole =
  | "owner"
  | "finance_manager"
  | "collector"
  | "accountant"
  | "viewer";

export type Permission =
  | "billing:manage"
  | "users:manage"
  | "integrations:manage"
  | "templates:approve"
  | "templates:propose"
  | "reminders:send"
  | "collection:write" // payment / promise / dispute
  | "reports:view_all"
  | "reports:view_assigned"
  | "data:export"
  | "audit:view";

const ROLE_PERMISSIONS: Record<OrgRole, ReadonlySet<Permission>> = {
  owner: new Set<Permission>([
    "billing:manage",
    "users:manage",
    "integrations:manage",
    "templates:approve",
    "templates:propose",
    "reminders:send",
    "collection:write",
    "reports:view_all",
    "reports:view_assigned",
    "data:export",
    "audit:view",
  ]),
  finance_manager: new Set<Permission>([
    "users:manage",
    "integrations:manage",
    "templates:approve",
    "templates:propose",
    "reminders:send",
    "collection:write",
    "reports:view_all",
    "reports:view_assigned",
    "data:export",
    "audit:view",
  ]),
  collector: new Set<Permission>([
    "templates:propose",
    "reminders:send",
    "collection:write",
    "reports:view_assigned",
  ]),
  accountant: new Set<Permission>([
    "reports:view_all",
    "reports:view_assigned",
    "data:export",
  ]),
  viewer: new Set<Permission>(["reports:view_all", "reports:view_assigned"]),
};

export function hasPermission(role: OrgRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function assertPermission(role: OrgRole, permission: Permission): void {
  if (!hasPermission(role, permission)) {
    throw new Error(`Forbidden: role '${role}' lacks permission '${permission}'`);
  }
}

export type PlanId = "starter" | "growth" | "business" | "enterprise";
export type FeatureFlag =
  | "dry_run"
  | "promises"
  | "partial_disputes"
  | "custom_whatsapp_number"
  | "accounting_firm_mode"
  | "api_access";

const PLAN_FEATURES: Record<PlanId, ReadonlySet<FeatureFlag>> = {
  starter: new Set<FeatureFlag>(["dry_run"]),
  growth: new Set<FeatureFlag>(["dry_run", "promises"]),
  business: new Set<FeatureFlag>([
    "dry_run",
    "promises",
    "partial_disputes",
    "custom_whatsapp_number",
    "api_access",
  ]),
  enterprise: new Set<FeatureFlag>([
    "dry_run",
    "promises",
    "partial_disputes",
    "custom_whatsapp_number",
    "accounting_firm_mode",
    "api_access",
  ]),
};

export function isFeatureEnabledForPlan(
  planId: PlanId,
  subscriptionStatus: "trialing" | "active" | "past_due" | "restricted" | "canceled",
  feature: FeatureFlag,
): boolean {
  if (subscriptionStatus === "restricted" || subscriptionStatus === "canceled") {
    return false;
  }
  return PLAN_FEATURES[planId]?.has(feature) ?? false;
}

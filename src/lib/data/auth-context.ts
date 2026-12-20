import { cookies } from "next/headers";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { hasPermission, type OrgRole, type Permission } from "@/lib/security/rbac";
import type { Json } from "@/lib/supabase/database.types";

export const ACTIVE_ORG_COOKIE = "hassil_active_org";

export interface AuthenticatedOrgContext {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  email: string | null;
  orgId: string;
  role: OrgRole;
  isSuperAdmin: boolean;
}

/**
 * Resolves the signed-in user via getClaims(), picks the active org from hassil_active_org cookie
 * (verified against active org_memberships under RLS), and enforces optional RBAC permissions.
 */
export async function requireOrgContext(
  requiredPermission?: Permission,
): Promise<
  | { ok: true; ctx: AuthenticatedOrgContext }
  | { ok: false; status: number; error: string }
> {
  if (!isSupabaseServerConfigured()) {
    return { ok: false, status: 503, error: "بيئة Supabase غير مهيأة" };
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims as { sub?: string; email?: string } | undefined;

  if (!claims?.sub) {
    return { ok: false, status: 401, error: "يرجى تسجيل الدخول أولاً / Authentication required" };
  }

  const [{ data: memberships }, { data: profile }] = await Promise.all([
    supabase
      .from("org_memberships")
      .select("org_id, role")
      .eq("user_id", claims.sub)
      .eq("status", "active"),
    supabase.from("profiles").select("is_super_admin").eq("id", claims.sub).maybeSingle(),
  ]);

  if (!memberships || memberships.length === 0) {
    return {
      ok: false,
      status: 403,
      error: "لا توجد منشأة مفعّلة لهذا الحساب — أكمل الإعداد عبر /onboarding",
    };
  }

  const cookieStore = await cookies();
  const preferredOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;
  const activeMembership =
    memberships.find((m) => m.org_id === preferredOrgId) ?? memberships[0];

  const role = activeMembership.role as OrgRole;
  if (requiredPermission && !hasPermission(role, requiredPermission)) {
    return {
      ok: false,
      status: 403,
      error: `صلاحيات غير كافية (${role} lacks ${requiredPermission})`,
    };
  }

  return {
    ok: true,
    ctx: {
      supabase,
      userId: claims.sub,
      email: claims.email ?? null,
      orgId: activeMembership.org_id,
      role,
      isSuperAdmin: Boolean(profile?.is_super_admin),
    },
  };
}

/** Appends an immutable event to public.audit_events. */
export async function logAuditEvent(
  ctx: AuthenticatedOrgContext,
  params: {
    action: string;
    entityType: string;
    entityId: string;
    before?: Json | null;
    after?: Json | null;
  },
): Promise<void> {
  await ctx.supabase.from("audit_events").insert({
    org_id: ctx.orgId,
    actor_type: "user",
    actor_id: ctx.userId,
    action: params.action,
    entity_type: params.entityType,
    entity_id: params.entityId,
    before_json: params.before ?? null,
    after_json: params.after ?? null,
  });
}

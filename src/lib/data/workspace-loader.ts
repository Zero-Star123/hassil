import { cookies } from "next/headers";
import { ACTIVE_ORG_COOKIE } from "./auth-context";
import type {
  AuditEntry,
  ConnectionViewModel,
  ConnectorCatalogItem,
  CustomerViewModel,
  DisputeViewModel,
  InvitationViewModel,
  InvoiceViewModel,
  MemberViewModel,
  PaymentViewModel,
  PlanViewModel,
  PromiseViewModel,
  ReminderJobViewModel,
  ReminderRuleViewModel,
  UserOrgOption,
  WorkspaceSnapshot,
} from "./types";
import { computeDashboardKpis, computeInvoiceBalance, diffDays } from "@/lib/domain/calculations";
import type { OrgRole, PlanId } from "@/lib/security/rbac";
import { createClient, isSupabaseServerConfigured } from "@/lib/supabase/server";

export type LoadedWorkspace =
  | { state: "unauthenticated"; userEmail: null }
  | { state: "no_org"; userEmail: string | null; isSuperAdmin: boolean }
  | {
      state: "ready";
      userId: string;
      userEmail: string | null;
      userRole: OrgRole;
      isSuperAdmin: boolean;
      userOrgs: UserOrgOption[];
      snapshot: WorkspaceSnapshot;
      auditEvents: AuditEntry[];
    };

export function getTodayRiyadhIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * 100% Live Supabase PostgreSQL workspace loader (zero mock or fallback data).
 */
export async function loadWorkspace(): Promise<LoadedWorkspace> {
  if (!isSupabaseServerConfigured()) {
    return { state: "unauthenticated", userEmail: null };
  }

  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims as { sub?: string; email?: string } | undefined;

  if (!claims?.sub) {
    return { state: "unauthenticated", userEmail: null };
  }

  const [{ data: memberships }, { data: selfProfile }] = await Promise.all([
    supabase
      .from("org_memberships")
      .select("org_id, role, organizations(id, name_ar, name_en, is_accounting_firm)")
      .eq("user_id", claims.sub)
      .eq("status", "active"),
    supabase.from("profiles").select("is_super_admin").eq("id", claims.sub).maybeSingle(),
  ]);

  if (!memberships || memberships.length === 0) {
    return {
      state: "no_org",
      userEmail: claims.email ?? null,
      isSuperAdmin: Boolean(selfProfile?.is_super_admin),
    };
  }

  const userOrgs: UserOrgOption[] = memberships.map((m) => {
    const orgRel = m.organizations as unknown as {
      id: string;
      name_ar: string;
      name_en: string | null;
      is_accounting_firm: boolean;
    } | null;
    return {
      orgId: m.org_id,
      nameAr: orgRel?.name_ar ?? "منشأة",
      nameEn: orgRel?.name_en ?? null,
      role: m.role as OrgRole,
      isAccountingFirm: Boolean(orgRel?.is_accounting_firm),
    };
  });

  const cookieStore = await cookies();
  const preferredOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value;
  const activeMembership =
    memberships.find((m) => m.org_id === preferredOrgId) ?? memberships[0];
  const orgId = activeMembership.org_id;
  const userRole = activeMembership.role as OrgRole;

  const todayIso = getTodayRiyadhIso();
  const periodYm = todayIso.slice(0, 7);
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);

  const [
    orgRes,
    subRes,
    plansRes,
    usageRes,
    membersRes,
    invitesRes,
    connectorsRes,
    connectionsRes,
    custRes,
    contRes,
    invRes,
    payRes,
    allocRes,
    promRes,
    promInvRes,
    dispRes,
    ruleRes,
    jobsRes,
    audRes,
    invoicesThisMonthRes,
  ] = await Promise.all([
    supabase.from("organizations").select("*").eq("id", orgId).single(),
    supabase.from("subscriptions").select("*").eq("org_id", orgId).maybeSingle(),
    supabase.from("plans").select("*").order("price_monthly_sar", { ascending: true }),
    supabase
      .from("usage_counters")
      .select("whatsapp_sent, whatsapp_addon_balance, emails_sent")
      .eq("org_id", orgId)
      .eq("period_ym", periodYm)
      .maybeSingle(),
    supabase
      .from("org_memberships")
      .select("id, user_id, role, status, profiles(full_name, email)")
      .eq("org_id", orgId),
    supabase
      .from("org_invitations")
      .select("id, email, role, status, expires_at")
      .eq("org_id", orgId)
      .eq("status", "pending"),
    supabase.from("connectors").select("*").order("availability", { ascending: true }),
    supabase.from("connections").select("*").eq("org_id", orgId).order("created_at", { ascending: false }),
    supabase
      .from("customers")
      .select("*")
      .eq("org_id", orgId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false }),
    supabase.from("customer_contacts").select("*").eq("org_id", orgId),
    supabase
      .from("invoices")
      .select("*")
      .eq("org_id", orgId)
      .is("deleted_at", null)
      .order("due_date", { ascending: true }),
    supabase
      .from("payments")
      .select("*")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase.from("payment_allocations").select("*").eq("org_id", orgId),
    supabase
      .from("payment_promises")
      .select("*")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase.from("promise_invoices").select("*").eq("org_id", orgId),
    supabase
      .from("disputes")
      .select("*")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase
      .from("reminder_rules")
      .select("*")
      .eq("org_id", orgId)
      .eq("is_default", true)
      .maybeSingle(),
    supabase
      .from("reminder_jobs")
      .select("*")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(20),
    supabase
      .from("audit_events")
      .select("id, action, entity_type, entity_id, actor_type, created_at")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("org_id", orgId)
      .is("deleted_at", null)
      .gte("created_at", monthStart.toISOString()),
  ]);

  const plans: PlanViewModel[] = (plansRes.data ?? []).map((p) => ({
    id: p.id as PlanId,
    nameAr: p.name_ar,
    nameEn: p.name_en,
    priceMonthlySar: Number(p.price_monthly_sar),
    priceAnnualSar: Number(p.price_annual_sar),
    maxUsers: p.max_users,
    maxInvoicesPerMonth: p.max_invoices_per_month,
    maxCustomers: p.max_customers,
    maxConnections: p.max_connections,
    includedWhatsappPerMonth: p.included_whatsapp_per_month,
    includedEmailsPerMonth: p.included_emails_per_month,
    features: (p.features_json ?? {}) as Record<string, boolean>,
  }));

  const currentPlanId = (subRes.data?.plan_id ?? "starter") as PlanId;
  const currentPlan = plans.find((p) => p.id === currentPlanId);
  const subscriptionStatus = (subRes.data?.status ??
    "trialing") as WorkspaceSnapshot["org"]["subscriptionStatus"];
  const whatsappEffectiveLimit =
    subscriptionStatus === "trialing"
      ? Math.min(currentPlan?.includedWhatsappPerMonth ?? 30, 30)
      : (currentPlan?.includedWhatsappPerMonth ?? 0);

  const members: MemberViewModel[] = (membersRes.data ?? []).map((m) => {
    const prof = m.profiles as unknown as { full_name: string; email: string } | null;
    return {
      id: m.id,
      userId: m.user_id,
      fullName: prof?.full_name ?? "—",
      email: prof?.email ?? "—",
      role: m.role as OrgRole,
      status: m.status as "active" | "disabled",
    };
  });
  const memberNameById = new Map(members.map((m) => [m.userId, m.fullName]));

  const invitations: InvitationViewModel[] = (invitesRes.data ?? []).map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    status: i.status,
    expiresAt: i.expires_at,
  }));

  const connectors: ConnectorCatalogItem[] = (connectorsRes.data ?? []).map((c) => ({
    id: c.id,
    nameAr: c.name_ar,
    nameEn: c.name_en,
    availability: c.availability as ConnectorCatalogItem["availability"],
    supportsOAuth: c.supports_oauth,
    supportsWebhooks: c.supports_webhooks,
    supportsIncrementalSync: c.supports_incremental_sync,
    rateLimitPerMin: c.rate_limit_per_min,
  }));

  const connections: ConnectionViewModel[] = (connectionsRes.data ?? []).map((c) => ({
    id: c.id,
    connectorId: c.connector_id,
    displayName: c.display_name,
    status: c.status,
    lastSyncAt: c.last_sync_at,
    lastSyncStatus: c.last_sync_status,
    consecutiveFailures: c.consecutive_failures,
  }));

  const contactByCust = new Map<
    string,
    NonNullable<typeof contRes.data>[number]
  >();
  for (const c of contRes.data ?? []) {
    if (!contactByCust.has(c.customer_id) || c.is_primary) {
      contactByCust.set(c.customer_id, c);
    }
  }

  const customers: CustomerViewModel[] = (custRes.data ?? []).map((c) => {
    const contact = contactByCust.get(c.id);
    return {
      id: c.id,
      legalName: c.legal_name,
      taxNumber: c.tax_number ?? "—",
      crNumber: c.cr_number,
      riskTag: c.risk_tag as CustomerViewModel["riskTag"],
      defaultTermsDays: c.default_terms_days,
      contactId: contact?.id ?? null,
      contactName: contact?.full_name ?? "—",
      contactRole: (contact?.role_title ?? "accounting") as CustomerViewModel["contactRole"],
      phoneE164: contact?.phone_e164 ?? "—",
      email: contact?.email ?? "—",
      whatsappOptIn: (contact?.whatsapp_opt_in ?? "not_requested") as CustomerViewModel["whatsappOptIn"],
      doNotAutoContact: contact?.do_not_auto_contact ?? false,
    };
  });
  const custNameById = new Map(customers.map((c) => [c.id, c.legalName]));

  const disputedAmountByInv = new Map<string, number>();
  for (const d of dispRes.data ?? []) {
    if (d.status === "open" || d.status === "under_review" || d.status === "awaiting_credit_note") {
      disputedAmountByInv.set(
        d.invoice_id,
        (disputedAmountByInv.get(d.invoice_id) ?? 0) + Number(d.disputed_amount),
      );
    }
  }

  const invoices: InvoiceViewModel[] = (invRes.data ?? []).map((inv) => {
    const total = Number(inv.total);
    const paidAmount = Number(inv.paid_amount);
    const creditedAmount = Number(inv.credited_amount);
    const balance = computeInvoiceBalance(total, paidAmount, creditedAmount);
    const status = inv.status as InvoiceViewModel["status"];
    const daysOverdue =
      status === "open" || status === "partially_paid"
        ? Math.max(diffDays(todayIso, inv.due_date), 0)
        : 0;
    return {
      id: inv.id,
      externalNumber: inv.external_number,
      customerId: inv.customer_id,
      customerName: inv.customer_name_snapshot || custNameById.get(inv.customer_id) || "—",
      sourceType: inv.source_type as InvoiceViewModel["sourceType"],
      sourceLabel:
        inv.source_type === "csv"
          ? "CSV"
          : inv.source_type === "api"
            ? "API"
            : inv.source_type === "email"
              ? "Email"
              : "Manual",
      status,
      issueDate: inv.issue_date,
      dueDate: inv.due_date,
      paidAt: inv.paid_at,
      total,
      paidAmount,
      creditedAmount,
      disputeFlag: inv.dispute_flag,
      disputedAmount: disputedAmountByInv.get(inv.id) ?? 0,
      assignedToName: inv.assigned_to ? (memberNameById.get(inv.assigned_to) ?? "—") : "—",
      collectionStage: inv.collection_stage,
      priority: inv.priority as InvoiceViewModel["priority"],
      nextActionDate: inv.next_action_date,
      poNumber: inv.po_number,
      internalNotes: inv.internal_notes ?? "",
      balance,
      daysOverdue,
    };
  });
  const invNoById = new Map(invoices.map((i) => [i.id, i.externalNumber]));

  const allocsByPayment = new Map<string, Array<{ invoiceNumber: string; amount: number }>>();
  for (const a of allocRes.data ?? []) {
    const list = allocsByPayment.get(a.payment_id) ?? [];
    list.push({
      invoiceNumber: invNoById.get(a.invoice_id) ?? a.invoice_id.slice(0, 8),
      amount: Number(a.allocated_amount),
    });
    allocsByPayment.set(a.payment_id, list);
  }

  const payments: PaymentViewModel[] = (payRes.data ?? []).map((p) => ({
    id: p.id,
    customerId: p.customer_id,
    customerName: custNameById.get(p.customer_id) ?? "—",
    amount: Number(p.amount),
    unallocatedAmount: Number(p.unallocated_amount),
    paymentDate: p.payment_date,
    method: p.method,
    referenceNo: p.reference_no ?? "—",
    matchStatus: p.match_status as PaymentViewModel["matchStatus"],
    reversedPaymentId: p.reversed_payment_id,
    reversalReason: p.reversal_reason,
    allocatedInvoices: allocsByPayment.get(p.id) ?? [],
  }));

  const invNosByPromise = new Map<string, string[]>();
  for (const pi of promInvRes.data ?? []) {
    const list = invNosByPromise.get(pi.promise_id) ?? [];
    list.push(invNoById.get(pi.invoice_id) ?? pi.invoice_id.slice(0, 8));
    invNosByPromise.set(pi.promise_id, list);
  }

  const promises: PromiseViewModel[] = (promRes.data ?? []).map((p) => ({
    id: p.id,
    customerId: p.customer_id,
    customerName: custNameById.get(p.customer_id) ?? "—",
    invoiceNumbers: invNosByPromise.get(p.id) ?? [],
    promisedAmount: Number(p.promised_amount),
    promisedDate: p.promised_date,
    channel: p.channel as PromiseViewModel["channel"],
    status: p.status as PromiseViewModel["status"],
    rescheduleCount: p.reschedule_count,
    maxReschedules: p.max_reschedules,
    notes: p.notes ?? "",
  }));

  const disputes: DisputeViewModel[] = (dispRes.data ?? []).map((d) => {
    const inv = invoices.find((i) => i.id === d.invoice_id);
    return {
      id: d.id,
      invoiceId: d.invoice_id,
      invoiceNumber: invNoById.get(d.invoice_id) ?? "—",
      customerName: inv?.customerName ?? "—",
      reasonCode: d.reason_code,
      disputedAmount: Number(d.disputed_amount),
      invoiceBalance: inv?.balance ?? 0,
      pauseMode: d.pause_mode as DisputeViewModel["pauseMode"],
      status: d.status as DisputeViewModel["status"],
      targetResolutionDate: d.target_resolution_date ?? "—",
      ownerName: d.owner_id ? (memberNameById.get(d.owner_id) ?? "—") : "—",
    };
  });

  const reminderRule: ReminderRuleViewModel | null = ruleRes.data
    ? {
        id: ruleRes.data.id,
        name: ruleRes.data.name,
        isActive: ruleRes.data.is_active,
        minBalanceSar: Number(ruleRes.data.min_balance_sar),
        cooldownHours: ruleRes.data.cooldown_hours,
        steps: Array.isArray(ruleRes.data.steps_json)
          ? (ruleRes.data.steps_json as Array<{ stage_key: string; offset_days: number; channel: string }>)
          : [],
      }
    : null;

  const recentReminderJobs: ReminderJobViewModel[] = (jobsRes.data ?? []).map((j) => ({
    id: j.id,
    invoiceNumber: invNoById.get(j.invoice_id) ?? "—",
    customerName: custNameById.get(j.customer_id) ?? "—",
    channel: j.channel,
    stageKey: j.stage_key,
    status: j.status,
    skipReason: j.skip_reason,
    isDryRun: j.is_dry_run,
    payloadPreview: j.payload_preview,
    createdAt: j.created_at,
  }));

  const kpis = computeDashboardKpis({
    invoices,
    promises,
    todayIso,
    periodDays: 90,
    historicalOnTimeRate: 0.6,
  });

  const lastConnSync = connections
    .map((c) => c.lastSyncAt)
    .filter((v): v is string => Boolean(v))
    .sort()
    .pop() ?? null;

  const org = orgRes.data;
  const startStr = org?.send_window_start?.slice(0, 5) ?? "09:00";
  const endStr = org?.send_window_end?.slice(0, 5) ?? "17:30";

  const snapshot: WorkspaceSnapshot = {
    todayIso,
    lastSyncAt: lastConnSync,
    org: {
      id: orgId,
      nameAr: org?.name_ar ?? "",
      nameEn: org?.name_en ?? org?.name_ar ?? "",
      crNumber: org?.cr_number ?? null,
      vatNumber: org?.vat_number ?? null,
      city: org?.city ?? null,
      planId: currentPlanId,
      subscriptionStatus,
      billingCycle: (subRes.data?.billing_cycle ?? "monthly") as "monthly" | "annual",
      trialEndsAt: subRes.data?.trial_ends_at ?? null,
      workingDays: org?.working_days ?? [0, 1, 2, 3, 4],
      sendWindowStart: startStr,
      sendWindowEnd: endStr,
      defaultTone: (org?.default_tone ?? "formal") as "friendly" | "formal" | "firm",
      workingWindow: `${startStr} – ${endStr} (${org?.timezone ?? "Asia/Riyadh"})`,
      isAccountingFirm: Boolean(org?.is_accounting_firm),
      whatsappUsed: usageRes.data?.whatsapp_sent ?? 0,
      whatsappLimit: whatsappEffectiveLimit,
    },
    usage: {
      usersCount: members.filter((m) => m.status === "active").length,
      pendingInvitesCount: invitations.length,
      customersCount: customers.length,
      invoicesThisMonth: invoicesThisMonthRes.count ?? 0,
      connectionsCount: connections.filter((c) => c.status !== "disconnected").length,
      whatsappSent: usageRes.data?.whatsapp_sent ?? 0,
      whatsappAddonBalance: usageRes.data?.whatsapp_addon_balance ?? 0,
      whatsappEffectiveLimit,
      emailsSent: usageRes.data?.emails_sent ?? 0,
    },
    plans,
    members,
    invitations,
    connectors,
    connections,
    customers,
    invoices,
    payments,
    promises,
    disputes,
    reminderRule,
    recentReminderJobs,
    kpis,
  };

  const auditEvents: AuditEntry[] = (audRes.data ?? []).map((a) => ({
    id: a.id,
    action: a.action,
    entityType: a.entity_type,
    entityId: a.entity_id,
    actorType: a.actor_type,
    createdAt: a.created_at,
  }));

  return {
    state: "ready",
    userId: claims.sub,
    userEmail: claims.email ?? null,
    userRole,
    isSuperAdmin: Boolean(selfProfile?.is_super_admin),
    userOrgs,
    snapshot,
    auditEvents,
  };
}

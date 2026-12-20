import type { DashboardKpis, InvoiceRecordForKpi, PromiseRecordForKpi } from "@/lib/domain/calculations";
import type { OrgRole, PlanId } from "@/lib/security/rbac";

export interface CustomerViewModel {
  id: string;
  legalName: string;
  taxNumber: string;
  crNumber: string | null;
  riskTag: "low" | "normal" | "high" | "vip";
  defaultTermsDays: number;
  contactId: string | null;
  contactName: string;
  contactRole: "accounting" | "procurement" | "finance_manager" | "executive" | "other";
  phoneE164: string;
  email: string;
  whatsappOptIn: "opted_in" | "not_requested" | "opted_out";
  doNotAutoContact: boolean;
}

export interface InvoiceViewModel extends InvoiceRecordForKpi {
  externalNumber: string;
  customerName: string;
  sourceType: "api" | "csv" | "manual" | "email";
  sourceLabel: string;
  assignedToName: string;
  collectionStage: string;
  priority: "low" | "normal" | "high" | "critical";
  nextActionDate: string | null;
  poNumber: string | null;
  internalNotes: string;
  balance: number;
  daysOverdue: number;
}

export interface PaymentViewModel {
  id: string;
  customerId: string;
  customerName: string;
  amount: number;
  unallocatedAmount: number;
  paymentDate: string;
  method: string;
  referenceNo: string;
  matchStatus: "unmatched" | "matched" | "discrepancy";
  reversedPaymentId: string | null;
  reversalReason: string | null;
  allocatedInvoices: Array<{ invoiceNumber: string; amount: number }>;
}

export interface PromiseViewModel extends PromiseRecordForKpi {
  id: string;
  customerId: string;
  customerName: string;
  invoiceNumbers: string[];
  channel: "phone" | "whatsapp" | "email" | "meeting";
  rescheduleCount: number;
  maxReschedules: number;
  notes: string;
}

export interface DisputeViewModel {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  customerName: string;
  reasonCode: string;
  disputedAmount: number;
  invoiceBalance: number;
  pauseMode: "disputed_part_only" | "entire_invoice";
  status: "open" | "under_review" | "resolved_accepted" | "resolved_rejected" | "awaiting_credit_note";
  targetResolutionDate: string;
  ownerName: string;
}

export interface PlanViewModel {
  id: PlanId;
  nameAr: string;
  nameEn: string;
  priceMonthlySar: number;
  priceAnnualSar: number;
  maxUsers: number;
  maxInvoicesPerMonth: number;
  maxCustomers: number;
  maxConnections: number;
  includedWhatsappPerMonth: number;
  includedEmailsPerMonth: number;
  features: Record<string, boolean>;
}

export interface UsageSummary {
  usersCount: number;
  pendingInvitesCount: number;
  customersCount: number;
  invoicesThisMonth: number;
  connectionsCount: number;
  whatsappSent: number;
  whatsappAddonBalance: number;
  whatsappEffectiveLimit: number;
  emailsSent: number;
}

export interface MemberViewModel {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  role: OrgRole;
  status: "active" | "disabled";
}

export interface InvitationViewModel {
  id: string;
  email: string;
  role: string;
  status: string;
  expiresAt: string;
}

export interface ConnectorCatalogItem {
  id: string;
  nameAr: string;
  nameEn: string;
  availability: "available" | "beta" | "coming_soon" | "on_request";
  supportsOAuth: boolean;
  supportsWebhooks: boolean;
  supportsIncrementalSync: boolean;
  rateLimitPerMin: number | null;
}

export interface ConnectionViewModel {
  id: string;
  connectorId: string;
  displayName: string;
  status: string;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  consecutiveFailures: number;
}

export interface ReminderRuleViewModel {
  id: string;
  name: string;
  isActive: boolean;
  minBalanceSar: number;
  cooldownHours: number;
  steps: Array<{ stage_key: string; offset_days: number; channel: string }>;
}

export interface ReminderJobViewModel {
  id: string;
  invoiceNumber: string;
  customerName: string;
  channel: string;
  stageKey: string;
  status: string;
  skipReason: string | null;
  isDryRun: boolean;
  payloadPreview: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: number;
  action: string;
  entityType: string;
  entityId: string;
  actorType: string;
  createdAt: string;
}

export interface UserOrgOption {
  orgId: string;
  nameAr: string;
  nameEn: string | null;
  role: OrgRole;
  isAccountingFirm: boolean;
}

export interface WorkspaceSnapshot {
  todayIso: string;
  lastSyncAt: string | null;
  org: {
    id: string;
    nameAr: string;
    nameEn: string;
    crNumber: string | null;
    vatNumber: string | null;
    city: string | null;
    planId: PlanId;
    subscriptionStatus: "trialing" | "active" | "past_due" | "restricted" | "canceled";
    billingCycle: "monthly" | "annual";
    trialEndsAt: string | null;
    workingDays: number[];
    sendWindowStart: string;
    sendWindowEnd: string;
    defaultTone: "friendly" | "formal" | "firm";
    workingWindow: string;
    isAccountingFirm: boolean;
    whatsappUsed: number;
    whatsappLimit: number;
  };
  usage: UsageSummary;
  plans: PlanViewModel[];
  members: MemberViewModel[];
  invitations: InvitationViewModel[];
  connectors: ConnectorCatalogItem[];
  connections: ConnectionViewModel[];
  customers: CustomerViewModel[];
  invoices: InvoiceViewModel[];
  payments: PaymentViewModel[];
  promises: PromiseViewModel[];
  disputes: DisputeViewModel[];
  reminderRule: ReminderRuleViewModel | null;
  recentReminderJobs: ReminderJobViewModel[];
  kpis: DashboardKpis;
}

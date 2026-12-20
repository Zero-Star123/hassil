-- HASSIL (حصّل) Core Multi-Tenant Schema Migration
-- Standards: PostgreSQL 16+, NUMERIC(14,2) for currency, TIMESTAMPTZ, strict multi-tenant org_id,
-- Canonical + Adapters + Raw Store architecture.

create extension if not exists pgcrypto;

-- 1. Organizations (Tenants)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null,
  name_en text,
  cr_number text,
  vat_number text,
  city text,
  currency text not null default 'SAR',
  timezone text not null default 'Asia/Riyadh',
  default_locale text not null default 'ar' check (default_locale in ('ar', 'en')),
  working_days smallint[] not null default array[0, 1, 2, 3, 4], -- Sun(0)..Thu(4)
  send_window_start time not null default '09:00:00',
  send_window_end time not null default '17:30:00',
  default_tone text not null default 'formal' check (default_tone in ('friendly', 'formal', 'firm')),
  is_accounting_firm boolean not null default false,
  parent_firm_org_id uuid references public.organizations(id) on delete set null,
  status text not null default 'trial' check (status in ('trial', 'active', 'restricted', 'suspended', 'canceled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists organizations_parent_firm_idx on public.organizations (parent_firm_org_id) where parent_firm_org_id is not null;

-- 2. User Profiles (mirrors auth.users safely)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null,
  phone_e164 text,
  preferred_locale text not null default 'ar' check (preferred_locale in ('ar', 'en')),
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Organization Memberships & RBAC
create table if not exists public.org_memberships (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'finance_manager', 'collector', 'accountant', 'viewer')),
  branch_scope uuid[],
  status text not null default 'active' check (status in ('active', 'disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint org_memberships_unique_member unique (org_id, user_id)
);

create index if not exists org_memberships_org_id_idx on public.org_memberships (org_id);
create index if not exists org_memberships_user_id_idx on public.org_memberships (user_id);

-- 4. Invitations (One-time 7-day token)
create table if not exists public.org_invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  email text not null,
  role text not null check (role in ('finance_manager', 'collector', 'accountant', 'viewer')),
  token_hash text not null unique,
  invited_by uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists org_invitations_org_id_idx on public.org_invitations (org_id);
create index if not exists org_invitations_invited_by_idx on public.org_invitations (invited_by);

-- 5. Plans, Subscriptions & Atomic Usage Counters (Server-side Entitlements)
create table if not exists public.plans (
  id text primary key check (id in ('starter', 'growth', 'business', 'enterprise')),
  name_ar text not null,
  name_en text not null,
  price_monthly_sar numeric(10,2) not null,
  price_annual_sar numeric(10,2) not null,
  max_users int not null,
  max_invoices_per_month int not null,
  max_customers int not null,
  max_connections int not null,
  included_whatsapp_per_month int not null,
  included_emails_per_month int not null,
  features_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_id text not null references public.plans(id),
  billing_cycle text not null default 'monthly' check (billing_cycle in ('monthly', 'annual')),
  status text not null default 'trialing' check (status in ('trialing', 'active', 'past_due', 'restricted', 'canceled')),
  gateway text check (gateway in ('moyasar', 'tap', 'manual')),
  gateway_customer_ref text,
  payment_token_ref text,
  trial_ends_at timestamptz default (now() + interval '14 days'),
  current_period_start timestamptz not null default now(),
  current_period_end timestamptz not null default (now() + interval '14 days'),
  grace_until timestamptz,
  cancel_at_period_end boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists subscriptions_plan_id_idx on public.subscriptions (plan_id);

create table if not exists public.usage_counters (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  period_ym text not null, -- e.g. '2026-12'
  invoices_synced int not null default 0,
  whatsapp_sent int not null default 0,
  whatsapp_addon_balance int not null default 0,
  emails_sent int not null default 0,
  updated_at timestamptz not null default now(),
  constraint usage_counters_org_period_unique unique (org_id, period_ym)
);

create index if not exists usage_counters_org_id_idx on public.usage_counters (org_id);

-- 6. Connectors Catalog, Org Connections, Credentials & Raw Ingestion Store
create table if not exists public.connectors (
  id text primary key, -- 'csv', 'zoho_sa', 'wafeq', 'qoyod', 'daftra', 'salla', 'zid', 'custom_api'
  name_ar text not null,
  name_en text not null,
  availability text not null check (availability in ('available', 'beta', 'coming_soon', 'on_request')),
  supports_oauth boolean not null default false,
  supports_webhooks boolean not null default false,
  supports_incremental_sync boolean not null default false,
  rate_limit_per_min int,
  capabilities_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  connector_id text not null references public.connectors(id),
  display_name text not null,
  status text not null default 'pending' check (status in ('pending', 'connected', 'auth_error', 'paused', 'disconnected')),
  last_sync_at timestamptz,
  last_sync_status text,
  consecutive_failures int not null default 0,
  auth_failed_since timestamptz,
  metadata_json jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists connections_org_id_idx on public.connections (org_id);
create index if not exists connections_connector_id_idx on public.connections (connector_id);
create index if not exists connections_created_by_idx on public.connections (created_by);

-- Server-only encrypted credentials table (Envelope Encryption: DEK wrapped by KMS KEK)
create table if not exists public.connection_credentials (
  connection_id uuid primary key references public.connections(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  encrypted_blob text not null,
  wrapped_dek text not null,
  key_version text not null default 'v1',
  token_expires_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists connection_credentials_org_id_idx on public.connection_credentials (org_id);

create table if not exists public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  connection_id uuid not null references public.connections(id) on delete cascade,
  mode text not null check (mode in ('initial_12m', 'incremental', 'nightly_reconcile', 'csv_import', 'webhook')),
  status text not null check (status in ('running', 'succeeded', 'partial', 'failed')),
  records_processed int not null default 0,
  records_created int not null default 0,
  records_updated int not null default 0,
  records_failed int not null default 0,
  error_summary text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists sync_runs_org_id_idx on public.sync_runs (org_id);
create index if not exists sync_runs_connection_id_idx on public.sync_runs (connection_id);

create table if not exists public.raw_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  connection_id uuid not null references public.connections(id) on delete cascade,
  entity_type text not null check (entity_type in ('customer', 'invoice', 'payment', 'credit_note')),
  external_id text not null,
  payload_hash text not null,
  raw_payload jsonb not null,
  fetched_at timestamptz not null default now(),
  constraint raw_records_unique_entity unique (org_id, connection_id, entity_type, external_id)
);

create index if not exists raw_records_org_id_idx on public.raw_records (org_id);
create index if not exists raw_records_connection_id_idx on public.raw_records (connection_id);

-- 7. Customers & Multi-Role Contacts
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  connection_id uuid references public.connections(id) on delete set null,
  external_id text,
  legal_name text not null,
  trade_name text,
  normalized_name text not null,
  cr_number text,
  tax_number text,
  default_terms_days int not null default 30,
  credit_limit numeric(14,2),
  risk_tag text not null default 'normal' check (risk_tag in ('low', 'normal', 'high', 'vip')),
  assigned_to uuid references public.profiles(id) on delete set null,
  internal_notes text,
  merged_into_customer_id uuid references public.customers(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists customers_source_unique_idx
  on public.customers (org_id, connection_id, external_id)
  where connection_id is not null and external_id is not null;
create index if not exists customers_org_id_idx on public.customers (org_id) where deleted_at is null;
create index if not exists customers_tax_number_idx on public.customers (org_id, tax_number) where tax_number is not null;
create index if not exists customers_assigned_to_idx on public.customers (assigned_to) where assigned_to is not null;

create table if not exists public.customer_contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  full_name text not null,
  role_title text not null default 'accounting' check (role_title in ('accounting', 'procurement', 'finance_manager', 'executive', 'other')),
  phone_e164 text,
  email text,
  preferred_locale text not null default 'ar' check (preferred_locale in ('ar', 'en')),
  preferred_channel text not null default 'whatsapp' check (preferred_channel in ('whatsapp', 'email', 'phone')),
  whatsapp_opt_in text not null default 'not_requested' check (whatsapp_opt_in in ('not_requested', 'opted_in', 'opted_out')),
  opt_in_at timestamptz,
  opt_in_source text,
  do_not_auto_contact boolean not null default false,
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists customer_contacts_org_id_idx on public.customer_contacts (org_id);
create index if not exists customer_contacts_customer_id_idx on public.customer_contacts (customer_id);

-- 8. Canonical Invoices (Read-only financial fields for synced invoices)
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  connection_id uuid references public.connections(id) on delete set null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  external_id text,
  external_number text not null,
  source_type text not null default 'manual' check (source_type in ('api', 'csv', 'manual', 'email')),
  source_updated_at timestamptz,
  payload_hash text,
  raw_payload jsonb,
  dedupe_fingerprint text,
  customer_name_snapshot text not null,
  customer_vat_snapshot text,
  issue_date date not null,
  due_date date not null,
  supply_date date,
  paid_at timestamptz,
  currency text not null default 'SAR',
  exchange_rate numeric(12,6) not null default 1.0,
  payment_terms_days int,
  subtotal numeric(14,2) not null default 0,
  tax_total numeric(14,2) not null default 0,
  total numeric(14,2) not null check (total >= 0),
  paid_amount numeric(14,2) not null default 0 check (paid_amount >= 0),
  credited_amount numeric(14,2) not null default 0 check (credited_amount >= 0),
  balance numeric(14,2) generated always as (greatest(total - paid_amount - credited_amount, 0)) stored,
  status text not null default 'open' check (status in ('open', 'partially_paid', 'paid', 'void', 'written_off')),
  -- Follow-up operational fields (editable in HASSIL)
  dispute_flag boolean not null default false,
  collection_stage text not null default 'new',
  assigned_to uuid references public.profiles(id) on delete set null,
  next_action_date date,
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high', 'critical')),
  reminders_paused_until timestamptz,
  internal_notes text,
  -- Reference & ZATCA read-only metadata
  po_number text,
  contract_ref text,
  branch_name text,
  salesperson text,
  attachment_url text,
  zatca_uuid text,
  zatca_qr_raw text,
  void_reason text,
  imported_at timestamptz not null default now(),
  last_synced_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists invoices_source_unique_idx
  on public.invoices (org_id, connection_id, external_id)
  where connection_id is not null and external_id is not null;
create index if not exists invoices_org_status_due_idx
  on public.invoices (org_id, status, due_date)
  where deleted_at is null;
create index if not exists invoices_customer_id_idx on public.invoices (customer_id);
create index if not exists invoices_assigned_to_idx on public.invoices (assigned_to) where assigned_to is not null;
create index if not exists invoices_dedupe_fp_idx on public.invoices (org_id, dedupe_fingerprint) where dedupe_fingerprint is not null;

-- 9. Payments & Multi-Invoice Allocations (Unmatched vs Matched + Reversals)
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  connection_id uuid references public.connections(id) on delete set null,
  external_id text,
  amount numeric(14,2) not null check (amount <> 0),
  unallocated_amount numeric(14,2) not null default 0 check (unallocated_amount >= 0),
  payment_date date not null,
  method text not null default 'bank_transfer' check (method in ('bank_transfer', 'mada', 'card', 'cash', 'cheque', 'gateway_link', 'other')),
  reference_no text,
  match_status text not null default 'unmatched' check (match_status in ('unmatched', 'matched', 'discrepancy')),
  matched_at timestamptz,
  reversed_payment_id uuid references public.payments(id) on delete restrict,
  reversal_reason text,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists payments_source_unique_idx
  on public.payments (org_id, connection_id, external_id)
  where connection_id is not null and external_id is not null;
create index if not exists payments_org_id_idx on public.payments (org_id);
create index if not exists payments_customer_id_idx on public.payments (customer_id);
create index if not exists payments_org_date_idx on public.payments (org_id, payment_date);

create table if not exists public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  payment_id uuid not null references public.payments(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  allocated_amount numeric(14,2) not null check (allocated_amount > 0),
  created_at timestamptz not null default now()
);

create index if not exists payment_allocations_org_id_idx on public.payment_allocations (org_id);
create index if not exists payment_allocations_payment_id_idx on public.payment_allocations (payment_id);
create index if not exists payment_allocations_invoice_id_idx on public.payment_allocations (invoice_id);

-- 10. Payment Promises (PTP) & Partial Disputes
create table if not exists public.payment_promises (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete restrict,
  contact_id uuid references public.customer_contacts(id) on delete set null,
  promised_amount numeric(14,2) not null check (promised_amount > 0),
  promised_date date not null,
  channel text not null default 'phone' check (channel in ('phone', 'whatsapp', 'email', 'meeting')),
  status text not null default 'active' check (status in ('active', 'fulfilled', 'partially_fulfilled', 'broken', 'rescheduled', 'canceled')),
  reschedule_count int not null default 0,
  max_reschedules int not null default 2,
  grace_hours int not null default 24,
  notes text,
  evaluated_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_promises_org_status_date_idx on public.payment_promises (org_id, status, promised_date);
create index if not exists payment_promises_customer_id_idx on public.payment_promises (customer_id);

create table if not exists public.promise_invoices (
  promise_id uuid not null references public.payment_promises(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  org_id uuid not null references public.organizations(id) on delete cascade,
  primary key (promise_id, invoice_id)
);

create index if not exists promise_invoices_org_id_idx on public.promise_invoices (org_id);
create index if not exists promise_invoices_invoice_id_idx on public.promise_invoices (invoice_id);

create table if not exists public.disputes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  reason_code text not null check (reason_code in ('pricing_error', 'quantity_mismatch', 'service_quality', 'not_delivered', 'duplicate_invoice', 'missing_po_or_approval', 'other')),
  disputed_amount numeric(14,2) not null check (disputed_amount > 0),
  pause_mode text not null default 'disputed_part_only' check (pause_mode in ('disputed_part_only', 'entire_invoice')),
  status text not null default 'open' check (status in ('open', 'under_review', 'resolved_accepted', 'resolved_rejected', 'awaiting_credit_note')),
  owner_id uuid references public.profiles(id) on delete set null,
  target_resolution_date date,
  description text,
  attachment_url text,
  resolved_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists disputes_org_status_idx on public.disputes (org_id, status);
create index if not exists disputes_invoice_id_idx on public.disputes (invoice_id);

-- 11. Collection Cadence Rules & Reminder Jobs (Idempotent Execution)
create table if not exists public.reminder_rules (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  is_default boolean not null default false,
  is_active boolean not null default true,
  min_balance_sar numeric(14,2) not null default 50.00,
  cooldown_hours int not null default 48,
  steps_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists reminder_rules_org_id_idx on public.reminder_rules (org_id);

create table if not exists public.reminder_jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  invoice_id uuid not null references public.invoices(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  contact_id uuid references public.customer_contacts(id) on delete set null,
  channel text not null check (channel in ('whatsapp', 'email', 'phone_task')),
  stage_key text not null,
  template_category text not null default 'utility' check (template_category in ('utility', 'internal_task')),
  idempotency_key text not null unique,
  scheduled_for timestamptz not null,
  status text not null default 'queued' check (status in ('queued', 'skipped', 'sent', 'delivered', 'read', 'failed')),
  skip_reason text,
  failure_reason text,
  provider_message_id text,
  is_dry_run boolean not null default false,
  payload_preview text,
  sent_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists reminder_jobs_org_status_idx on public.reminder_jobs (org_id, status, scheduled_for);
create index if not exists reminder_jobs_invoice_id_idx on public.reminder_jobs (invoice_id);
create index if not exists reminder_jobs_customer_id_idx on public.reminder_jobs (customer_id);

-- 12. Append-Only Audit Events & Consent-Based Support Sessions
create table if not exists public.audit_events (
  id bigint generated always as identity primary key,
  org_id uuid references public.organizations(id) on delete set null,
  actor_type text not null check (actor_type in ('user', 'system', 'sync', 'admin_support')),
  actor_id uuid,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  before_json jsonb,
  after_json jsonb,
  ip_address text,
  created_at timestamptz not null default now()
);

create index if not exists audit_events_org_created_idx on public.audit_events (org_id, created_at desc);

create table if not exists public.support_sessions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  admin_user_id uuid not null references public.profiles(id) on delete restrict,
  approved_by_user_id uuid references public.profiles(id) on delete set null,
  reason text not null,
  status text not null default 'requested' check (status in ('requested', 'approved', 'active', 'expired', 'revoked')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists support_sessions_org_id_idx on public.support_sessions (org_id);

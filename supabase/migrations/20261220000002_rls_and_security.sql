-- HASSIL (حصّل) Row Level Security (RLS), Tenant Isolation & Database Functions
-- Strictly follows Supabase & Postgres Security Best Practices:
-- 1. Non-exposed `private` schema for SECURITY DEFINER helpers
-- 2. Explicit `(select auth.uid())` wrapping for cached evaluation
-- 3. `FORCE ROW LEVEL SECURITY` on all tenant tables
-- 4. Server-only lock on credentials and raw_records
-- 5. Append-only protection on audit_events

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Helper: verify active membership in target_org_id for the authenticated user
create or replace function private.is_org_member(target_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then false
    else exists (
      select 1
      from public.org_memberships m
      where m.org_id = target_org_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
    )
  end;
$$;

-- Helper: verify specific role(s) in target_org_id
create or replace function private.has_org_role(target_org_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select auth.uid()) is null then false
    else exists (
      select 1
      from public.org_memberships m
      where m.org_id = target_org_id
        and m.user_id = (select auth.uid())
        and m.status = 'active'
        and m.role = any(allowed_roles)
    )
  end;
$$;

revoke execute on function private.is_org_member(uuid) from public, anon;
grant execute on function private.is_org_member(uuid) to authenticated;

revoke execute on function private.has_org_role(uuid, text[]) from public, anon;
grant execute on function private.has_org_role(uuid, text[]) to authenticated;

-- Auto-create profile when auth.users record is inserted
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(new.email, 'user'), '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Prevent client-side privilege escalation on profiles.is_super_admin
create or replace function private.protect_profile_admin_flag()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') and new.is_super_admin is distinct from old.is_super_admin then
    raise exception 'Cannot modify super admin flag';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_profile_admin_flag on public.profiles;
create trigger trg_protect_profile_admin_flag
  before update on public.profiles
  for each row execute function private.protect_profile_admin_flag();

-- Atomic WhatsApp Quota Consumption (prevents race-condition over-sending)
create or replace function private.consume_whatsapp_quota(target_org_id uuid)
returns table (allowed boolean, remaining int, source text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period text := to_char(now() at time zone 'Asia/Riyadh', 'YYYY-MM');
  v_included int := 0;
  v_status text;
  v_used int;
  v_addon int;
begin
  select s.status, p.included_whatsapp_per_month
  into v_status, v_included
  from public.subscriptions s
  join public.plans p on p.id = s.plan_id
  where s.org_id = target_org_id
  for update of s;

  if v_status is null or v_status not in ('trialing', 'active', 'past_due') then
    return query select false, 0, 'subscription_inactive';
    return;
  end if;

  if v_status = 'trialing' then
    v_included := least(v_included, 30); -- Safe closed-trial message cap
  end if;

  insert into public.usage_counters (org_id, period_ym)
  values (target_org_id, v_period)
  on conflict (org_id, period_ym) do nothing;

  -- Try included monthly plan allowance first
  update public.usage_counters
  set whatsapp_sent = whatsapp_sent + 1,
      updated_at = now()
  where org_id = target_org_id
    and period_ym = v_period
    and whatsapp_sent < v_included
  returning whatsapp_sent, whatsapp_addon_balance into v_used, v_addon;

  if found then
    return query select true, (v_included - v_used + v_addon), 'plan_included';
    return;
  end if;

  -- Fallback to prepaid add-on bundle
  update public.usage_counters
  set whatsapp_addon_balance = whatsapp_addon_balance - 1,
      whatsapp_sent = whatsapp_sent + 1,
      updated_at = now()
  where org_id = target_org_id
    and period_ym = v_period
    and whatsapp_addon_balance > 0
  returning whatsapp_addon_balance into v_addon;

  if found then
    return query select true, v_addon, 'prepaid_addon';
    return;
  end if;

  return query select false, 0, 'quota_exceeded';
end;
$$;

revoke execute on function private.consume_whatsapp_quota(uuid) from public, anon, authenticated;

-- Enable and FORCE RLS on ALL public tables
alter table public.organizations enable row level security;
alter table public.organizations force row level security;

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

alter table public.org_memberships enable row level security;
alter table public.org_memberships force row level security;

alter table public.org_invitations enable row level security;
alter table public.org_invitations force row level security;

alter table public.plans enable row level security;
alter table public.plans force row level security;

alter table public.subscriptions enable row level security;
alter table public.subscriptions force row level security;

alter table public.usage_counters enable row level security;
alter table public.usage_counters force row level security;

alter table public.connectors enable row level security;
alter table public.connectors force row level security;

alter table public.connections enable row level security;
alter table public.connections force row level security;

alter table public.connection_credentials enable row level security;
alter table public.connection_credentials force row level security;

alter table public.sync_runs enable row level security;
alter table public.sync_runs force row level security;

alter table public.raw_records enable row level security;
alter table public.raw_records force row level security;

alter table public.customers enable row level security;
alter table public.customers force row level security;

alter table public.customer_contacts enable row level security;
alter table public.customer_contacts force row level security;

alter table public.invoices enable row level security;
alter table public.invoices force row level security;

alter table public.payments enable row level security;
alter table public.payments force row level security;

alter table public.payment_allocations enable row level security;
alter table public.payment_allocations force row level security;

alter table public.payment_promises enable row level security;
alter table public.payment_promises force row level security;

alter table public.promise_invoices enable row level security;
alter table public.promise_invoices force row level security;

alter table public.disputes enable row level security;
alter table public.disputes force row level security;

alter table public.reminder_rules enable row level security;
alter table public.reminder_rules force row level security;

alter table public.reminder_jobs enable row level security;
alter table public.reminder_jobs force row level security;

alter table public.audit_events enable row level security;
alter table public.audit_events force row level security;

alter table public.support_sessions enable row level security;
alter table public.support_sessions force row level security;

-- Lock down sensitive internal tables from direct Data API access
revoke all on public.connection_credentials from anon, authenticated;
revoke all on public.raw_records from anon, authenticated;
revoke update, delete on public.audit_events from anon, authenticated;
revoke update, delete on public.payments from anon, authenticated;

-- Public Catalogs (read-only for authenticated)
create policy plans_select_authenticated on public.plans
  for select to authenticated using (true);

create policy connectors_select_authenticated on public.connectors
  for select to authenticated using (true);

-- Profiles
create policy profiles_select_self on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create policy profiles_update_self on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Organizations
create policy orgs_select_member on public.organizations
  for select to authenticated
  using ((select private.is_org_member(id)));

create policy orgs_update_owner_finance on public.organizations
  for update to authenticated
  using ((select private.has_org_role(id, array['owner', 'finance_manager'])))
  with check ((select private.has_org_role(id, array['owner', 'finance_manager'])));

-- Org Memberships
create policy memberships_select_member on public.org_memberships
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy memberships_manage_owner_finance on public.org_memberships
  for all to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));

-- Invitations
create policy invitations_manage_owner_finance on public.org_invitations
  for all to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));

-- Subscriptions & Usage Counters (Read for members; mutations only server-side)
create policy subscriptions_select_member on public.subscriptions
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy usage_counters_select_member on public.usage_counters
  for select to authenticated
  using ((select private.is_org_member(org_id)));

-- Connections & Sync Runs
create policy connections_select_member on public.connections
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy connections_manage_owner_finance on public.connections
  for all to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));

create policy sync_runs_select_member on public.sync_runs
  for select to authenticated
  using ((select private.is_org_member(org_id)));

-- Customers & Contacts
create policy customers_select_member on public.customers
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy customers_write_collectors on public.customers
  for insert to authenticated
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

create policy customers_update_collectors on public.customers
  for update to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

create policy contacts_select_member on public.customer_contacts
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy contacts_write_collectors on public.customer_contacts
  for all to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

-- Invoices
create policy invoices_select_member on public.invoices
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy invoices_insert_collectors on public.invoices
  for insert to authenticated
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

create policy invoices_update_collectors on public.invoices
  for update to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

-- Payments & Allocations (Append/Reversal model: no UPDATE/DELETE via client)
create policy payments_select_member on public.payments
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy payments_insert_collectors on public.payments
  for insert to authenticated
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

create policy allocations_select_member on public.payment_allocations
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy allocations_insert_collectors on public.payment_allocations
  for insert to authenticated
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

-- Payment Promises & Disputes
create policy promises_select_member on public.payment_promises
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy promises_write_collectors on public.payment_promises
  for all to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

create policy promise_invoices_select_member on public.promise_invoices
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy promise_invoices_write_collectors on public.promise_invoices
  for all to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

create policy disputes_select_member on public.disputes
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy disputes_write_collectors on public.disputes
  for all to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

-- Reminder Rules & Jobs
create policy reminder_rules_select_member on public.reminder_rules
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy reminder_rules_manage_owner_finance on public.reminder_rules
  for all to authenticated
  using ((select private.has_org_role(org_id, array['owner', 'finance_manager'])))
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));

create policy reminder_jobs_select_member on public.reminder_jobs
  for select to authenticated
  using ((select private.is_org_member(org_id)));

create policy reminder_jobs_insert_collectors on public.reminder_jobs
  for insert to authenticated
  with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

-- Audit Events (Read-only for Owner & Finance Manager; inserts via authenticated/server)
create policy audit_events_select_owner_finance on public.audit_events
  for select to authenticated
  using (org_id is not null and (select private.has_org_role(org_id, array['owner', 'finance_manager'])));

create policy audit_events_insert_member on public.audit_events
  for insert to authenticated
  with check (org_id is not null and (select private.is_org_member(org_id)));

-- Support Sessions (Owner views/approves)
create policy support_sessions_owner on public.support_sessions
  for all to authenticated
  using ((select private.has_org_role(org_id, array['owner'])))
  with check ((select private.has_org_role(org_id, array['owner'])));

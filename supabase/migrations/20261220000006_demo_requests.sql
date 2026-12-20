-- Public Lead Qualification table for Demo Requests (/demo)
-- Strict PDPL rule: anonymous visitors can INSERT only; NO SELECT/UPDATE/DELETE for anon or authenticated.

create table if not exists public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  company_name text not null,
  email text not null,
  phone_e164 text,
  accounting_system text not null,
  monthly_invoices_band text not null,
  monthly_credit_sales_sar text,
  pdpl_consent boolean not null check (pdpl_consent = true),
  status text not null default 'new' check (status in ('new', 'contacted', 'scheduled', 'closed')),
  created_at timestamptz not null default now()
);

alter table public.demo_requests enable row level security;
alter table public.demo_requests force row level security;

revoke all on public.demo_requests from anon, authenticated;
grant insert on public.demo_requests to anon, authenticated;

create policy demo_requests_insert_public on public.demo_requests
  for insert to anon, authenticated
  with check (pdpl_consent = true);

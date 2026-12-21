create table if not exists public.org_api_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  label text not null,
  key_prefix text not null,
  key_hash text not null unique,
  scopes text[] not null default array['invoices:read','customers:read']::text[],
  created_by uuid references auth.users(id) on delete set null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_org_api_keys_org_id on public.org_api_keys(org_id);
create index if not exists idx_org_api_keys_created_by on public.org_api_keys(created_by);

alter table public.org_api_keys enable row level security;
alter table public.org_api_keys force row level security;

revoke all on public.org_api_keys from anon, authenticated;
grant select, insert, update on public.org_api_keys to authenticated;

create policy org_api_keys_select_owner_finance on public.org_api_keys
  for select to authenticated
  using (private.has_org_role(org_id, array['owner','finance_manager']));

create policy org_api_keys_insert_owner on public.org_api_keys
  for insert to authenticated
  with check (private.has_org_role(org_id, array['owner']));

create policy org_api_keys_update_owner on public.org_api_keys
  for update to authenticated
  using (private.has_org_role(org_id, array['owner']))
  with check (private.has_org_role(org_id, array['owner']));

create table if not exists public.org_whatsapp_channels (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null unique references public.organizations(id) on delete cascade,
  display_phone_label text not null,
  phone_number_id text not null,
  waba_id text,
  status text not null default 'configured' check (status in ('configured','verified','disabled')),
  encrypted_token_blob text not null,
  wrapped_dek text not null,
  key_version text not null default 'v1',
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_org_wa_channels_updated_by on public.org_whatsapp_channels(updated_by);

alter table public.org_whatsapp_channels enable row level security;
alter table public.org_whatsapp_channels force row level security;

revoke all on public.org_whatsapp_channels from anon, authenticated;

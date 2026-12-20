-- HASSIL (حصّل) Atomic Tenant Onboarding Bootstrap RPC
-- Allows a verified authenticated user to create their initial organization,
-- receive the 'owner' membership, initialize a 14-day Growth trial subscription,
-- create a default collection cadence rule, and append an audit record atomically.

create or replace function public.create_organization_workspace(
  p_name_ar text,
  p_name_en text default null,
  p_cr_number text default null,
  p_city text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_org_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if nullif(trim(p_name_ar), '') is null then
    raise exception 'Organization Arabic name is required';
  end if;

  -- Ensure profile row exists
  insert into public.profiles (id, email, full_name)
  select u.id, coalesce(u.email, ''), coalesce(nullif(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(coalesce(u.email, 'user'), '@', 1))
  from auth.users u
  where u.id = v_user_id
  on conflict (id) do nothing;

  insert into public.organizations (name_ar, name_en, cr_number, city, status)
  values (trim(p_name_ar), nullif(trim(p_name_en), ''), nullif(trim(p_cr_number), ''), nullif(trim(p_city), ''), 'trial')
  returning id into v_org_id;

  insert into public.org_memberships (org_id, user_id, role, status)
  values (v_org_id, v_user_id, 'owner', 'active');

  insert into public.subscriptions (org_id, plan_id, billing_cycle, status)
  values (v_org_id, 'growth', 'monthly', 'trialing');

  insert into public.reminder_rules (org_id, name, is_default, is_active, min_balance_sar, cooldown_hours, steps_json)
  values (
    v_org_id,
    'التسلسل الافتراضي للمتابعة',
    true,
    true,
    50.00,
    48,
    '[
      {"stage_key": "pre_due_5", "offset_days": -5, "channel": "whatsapp"},
      {"stage_key": "due_today", "offset_days": 0, "channel": "whatsapp"},
      {"stage_key": "overdue_3", "offset_days": 3, "channel": "email"},
      {"stage_key": "overdue_7", "offset_days": 7, "channel": "whatsapp"},
      {"stage_key": "overdue_14", "offset_days": 14, "channel": "phone_task"},
      {"stage_key": "overdue_30", "offset_days": 30, "channel": "phone_task"}
    ]'::jsonb
  );

  insert into public.audit_events (org_id, actor_type, actor_id, action, entity_type, entity_id, after_json)
  values (
    v_org_id,
    'user',
    v_user_id,
    'organization.created',
    'organizations',
    v_org_id::text,
    jsonb_build_object('name_ar', trim(p_name_ar), 'plan_id', 'growth', 'status', 'trialing')
  );

  return v_org_id;
end;
$$;

revoke execute on function public.create_organization_workspace(text, text, text, text) from public, anon;
grant execute on function public.create_organization_workspace(text, text, text, text) to authenticated;

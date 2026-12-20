-- HASSIL (حصّل) Performance Advisor Fixes
-- 1. Add missing covering indexes on foreign key columns
-- 2. Split FOR ALL policies into INSERT/UPDATE/DELETE to eliminate duplicate SELECT policy evaluation

create index if not exists customers_connection_id_idx on public.customers (connection_id) where connection_id is not null;
create index if not exists customers_merged_into_idx on public.customers (merged_into_customer_id) where merged_into_customer_id is not null;
create index if not exists disputes_created_by_idx on public.disputes (created_by) where created_by is not null;
create index if not exists disputes_owner_id_idx on public.disputes (owner_id) where owner_id is not null;
create index if not exists invoices_connection_id_idx on public.invoices (connection_id) where connection_id is not null;
create index if not exists invoices_created_by_idx on public.invoices (created_by) where created_by is not null;
create index if not exists payment_promises_contact_id_idx on public.payment_promises (contact_id) where contact_id is not null;
create index if not exists payment_promises_created_by_idx on public.payment_promises (created_by) where created_by is not null;
create index if not exists payments_connection_id_idx on public.payments (connection_id) where connection_id is not null;
create index if not exists payments_created_by_idx on public.payments (created_by) where created_by is not null;
create index if not exists payments_reversed_payment_id_idx on public.payments (reversed_payment_id) where reversed_payment_id is not null;
create index if not exists reminder_jobs_contact_id_idx on public.reminder_jobs (contact_id) where contact_id is not null;
create index if not exists support_sessions_admin_user_id_idx on public.support_sessions (admin_user_id);
create index if not exists support_sessions_approved_by_user_id_idx on public.support_sessions (approved_by_user_id) where approved_by_user_id is not null;

-- Replace FOR ALL with explicit INSERT/UPDATE/DELETE policies so SELECT evaluates a single policy
drop policy if exists connections_manage_owner_finance on public.connections;
create policy connections_insert_owner_finance on public.connections for insert to authenticated with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));
create policy connections_update_owner_finance on public.connections for update to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager']))) with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));
create policy connections_delete_owner_finance on public.connections for delete to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));

drop policy if exists contacts_write_collectors on public.customer_contacts;
create policy contacts_insert_collectors on public.customer_contacts for insert to authenticated with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));
create policy contacts_update_collectors on public.customer_contacts for update to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector']))) with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));
create policy contacts_delete_collectors on public.customer_contacts for delete to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

drop policy if exists disputes_write_collectors on public.disputes;
create policy disputes_insert_collectors on public.disputes for insert to authenticated with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));
create policy disputes_update_collectors on public.disputes for update to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector']))) with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));
create policy disputes_delete_collectors on public.disputes for delete to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

drop policy if exists memberships_manage_owner_finance on public.org_memberships;
create policy memberships_insert_owner_finance on public.org_memberships for insert to authenticated with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));
create policy memberships_update_owner_finance on public.org_memberships for update to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager']))) with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));
create policy memberships_delete_owner_finance on public.org_memberships for delete to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));

drop policy if exists promises_write_collectors on public.payment_promises;
create policy promises_insert_collectors on public.payment_promises for insert to authenticated with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));
create policy promises_update_collectors on public.payment_promises for update to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector']))) with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));
create policy promises_delete_collectors on public.payment_promises for delete to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

drop policy if exists promise_invoices_write_collectors on public.promise_invoices;
create policy promise_invoices_insert_collectors on public.promise_invoices for insert to authenticated with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));
create policy promise_invoices_update_collectors on public.promise_invoices for update to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector']))) with check ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));
create policy promise_invoices_delete_collectors on public.promise_invoices for delete to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager', 'collector'])));

drop policy if exists reminder_rules_manage_owner_finance on public.reminder_rules;
create policy reminder_rules_insert_owner_finance on public.reminder_rules for insert to authenticated with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));
create policy reminder_rules_update_owner_finance on public.reminder_rules for update to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager']))) with check ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));
create policy reminder_rules_delete_owner_finance on public.reminder_rules for delete to authenticated using ((select private.has_org_role(org_id, array['owner', 'finance_manager'])));

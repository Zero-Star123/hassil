-- HASSIL (حصّل) Initial Catalog Seed: Plans & Connectors

insert into public.plans (
  id, name_ar, name_en, price_monthly_sar, price_annual_sar,
  max_users, max_invoices_per_month, max_customers, max_connections,
  included_whatsapp_per_month, included_emails_per_month, features_json
)
values
  (
    'starter', 'البداية (Starter)', 'Starter', 149.00, 1490.00,
    2, 250, 100, 1, 100, 1000,
    '{"dry_run": true, "promises": false, "partial_disputes": false, "custom_whatsapp_number": false, "accounting_firm_mode": false, "api_access": false}'::jsonb
  ),
  (
    'growth', 'النمو (Growth)', 'Growth', 299.00, 2990.00,
    5, 1500, 750, 2, 400, 5000,
    '{"dry_run": true, "promises": true, "partial_disputes": false, "custom_whatsapp_number": false, "accounting_firm_mode": false, "api_access": false}'::jsonb
  ),
  (
    'business', 'الأعمال (Business)', 'Business', 599.00, 5990.00,
    15, 5000, 3000, 5, 1000, 20000,
    '{"dry_run": true, "promises": true, "partial_disputes": true, "custom_whatsapp_number": true, "accounting_firm_mode": false, "api_access": true}'::jsonb
  ),
  (
    'enterprise', 'المؤسسات والمكاتب (Enterprise)', 'Enterprise & Accounting Firms', 1299.00, 12990.00,
    100, 50000, 25000, 25, 3000, 100000,
    '{"dry_run": true, "promises": true, "partial_disputes": true, "custom_whatsapp_number": true, "accounting_firm_mode": true, "api_access": true}'::jsonb
  )
on conflict (id) do update set
  name_ar = excluded.name_ar,
  name_en = excluded.name_en,
  price_monthly_sar = excluded.price_monthly_sar,
  price_annual_sar = excluded.price_annual_sar,
  max_users = excluded.max_users,
  max_invoices_per_month = excluded.max_invoices_per_month,
  max_customers = excluded.max_customers,
  max_connections = excluded.max_connections,
  included_whatsapp_per_month = excluded.included_whatsapp_per_month,
  included_emails_per_month = excluded.included_emails_per_month,
  features_json = excluded.features_json;

insert into public.connectors (
  id, name_ar, name_en, availability, supports_oauth, supports_webhooks, supports_incremental_sync, rate_limit_per_min, capabilities_json
)
values
  ('csv', 'استيراد CSV / Excel', 'CSV / Excel Import', 'available', false, false, false, null, '{"utf8_bom": true, "dry_run": true, "max_rows": 20000}'::jsonb),
  ('zoho_sa', 'زوهو بوكس السعودية', 'Zoho Books (SA)', 'available', true, true, true, 100, '{"domain": "zohoapis.sa", "oauth_domain": "accounts.zoho.sa"}'::jsonb),
  ('wafeq', 'وافق', 'Wafeq', 'available', true, false, true, 60, '{"domain": "api.wafeq.com/v1", "polling_required": true}'::jsonb),
  ('qoyod', 'قيود', 'Qoyod', 'coming_soon', true, true, true, 60, '{"note": "Pending partner sandbox verification"}'::jsonb),
  ('daftra', 'دفترة', 'Daftra', 'coming_soon', true, true, true, 60, '{"note": "Pending App Hub listing verification"}'::jsonb),
  ('custom_api', 'واجهة حصّل البرمجية', 'HASSIL Public API', 'on_request', false, true, true, 120, '{"read_write_ingestion": true}'::jsonb),
  ('salla', 'سلة (متاجر الجملة)', 'Salla (B2B)', 'coming_soon', true, true, true, 60, '{"deferred_to_v2": true}'::jsonb),
  ('zid', 'زد (متاجر الجملة)', 'Zid (B2B)', 'coming_soon', true, true, true, 60, '{"deferred_to_v2": true}'::jsonb)
on conflict (id) do update set
  name_ar = excluded.name_ar,
  name_en = excluded.name_en,
  availability = excluded.availability,
  supports_oauth = excluded.supports_oauth,
  supports_webhooks = excluded.supports_webhooks,
  supports_incremental_sync = excluded.supports_incremental_sync,
  rate_limit_per_min = excluded.rate_limit_per_min,
  capabilities_json = excluded.capabilities_json;

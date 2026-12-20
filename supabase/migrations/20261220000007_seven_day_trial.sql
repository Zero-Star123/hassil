-- HASSIL (حصّل) Change default free trial duration from 14 days to 7 days.

alter table public.subscriptions
  alter column trial_ends_at set default (now() + interval '7 days'),
  alter column current_period_end set default (now() + interval '7 days');

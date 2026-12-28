-- 0018 email preferences: the language someone's emails are written in, and whether they want
-- message and viewing alerts. Private to each person (profiles are public, so not stored there).
-- No row = English, alerts on.
create table if not exists public.email_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  locale text not null default 'en' check (locale ~ '^[a-z]{2,3}$'),
  alerts boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.email_preferences enable row level security;
drop policy if exists "People manage their own email preferences" on public.email_preferences;
create policy "People manage their own email preferences" on public.email_preferences
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.email_preferences from anon;
-- Said out loud: Supabase no longer gives new tables to the website and app by itself.
grant select, insert, update, delete on public.email_preferences to authenticated, service_role;

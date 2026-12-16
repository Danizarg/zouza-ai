-- 0012 subscriptions: a copy of what Stripe says each person pays for. Written only by the
-- website's server (service role) from Stripe webhooks; a person can read their own row and
-- change nothing. Safe to apply before payments are switched on.

create table if not exists public.subscriptions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  stripe_customer_id text not null unique,
  stripe_subscription_id text,
  plan text not null default 'free' check (plan in ('free', 'plus', 'pro', 'agency', 'enterprise')),
  status text not null default 'none',
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

drop policy if exists "People read their own subscription" on public.subscriptions;
create policy "People read their own subscription" on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
grant select, insert, update, delete on public.subscriptions to service_role;

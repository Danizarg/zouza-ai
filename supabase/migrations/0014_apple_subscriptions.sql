-- 0014 Apple subscriptions: plans bought with an in-app purchase on the iPhone app. RevenueCat
-- tells the website (POST /api/billing/apple), and the website copies what RevenueCat says into
-- this table. Like public.subscriptions it is written only by the website's server (service
-- role); a person can read their own row and change nothing.
--
-- plan_of() now looks at both tables and returns the higher plan, so the listing and photo
-- limits from 0013 follow whichever way a person paid. Safe to apply before the app ships.

create table if not exists public.apple_subscriptions (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  product_id text,
  original_transaction_id text,
  plan text not null default 'free' check (plan in ('free', 'plus', 'pro', 'agency', 'enterprise')),
  status text not null default 'none',
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  is_sandbox boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.apple_subscriptions enable row level security;

drop policy if exists "People read their own Apple subscription" on public.apple_subscriptions;
create policy "People read their own Apple subscription" on public.apple_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.apple_subscriptions from anon, authenticated;
grant select on public.apple_subscriptions to authenticated;
grant select, insert, update, delete on public.apple_subscriptions to service_role;

-- The plan a person is entitled to right now, from Stripe or Apple, whichever is higher.
-- Same rules as before: security definer, and a signed-in person only gets an answer about
-- themselves.
create or replace function public.plan_of(person uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.plan
       from (
         select s.plan from public.subscriptions s
          where s.user_id = person and s.status in ('active', 'trialing', 'past_due')
         union all
         select a.plan from public.apple_subscriptions a
          where a.user_id = person and a.status in ('active', 'trialing', 'past_due')
       ) p
      where ((select auth.uid()) is null or (select auth.uid()) = person)
      order by case p.plan
                 when 'enterprise' then 4
                 when 'agency' then 3
                 when 'pro' then 2
                 when 'plus' then 1
                 else 0
               end desc
      limit 1),
    'free');
$$;

revoke execute on function public.plan_of(uuid) from public, anon;
grant execute on function public.plan_of(uuid) to authenticated, service_role;

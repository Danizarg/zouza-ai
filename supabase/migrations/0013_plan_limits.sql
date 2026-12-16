-- 0013 plan limits: how many homes a person can have live, and how many photos per home.
-- Apply this on the day payments go live, not before: from then on a free account can
-- have one live listing. Listings that are already live stay live.
--
-- The numbers match lib/billing/plans.ts: change them in both places.

-- The plan a person is entitled to right now. Security definer, so the triggers below can
-- ask without opening the subscriptions table up. A signed-in person only gets an answer
-- about themselves, so nobody can look up what someone else pays for.
create or replace function public.plan_of(person uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.plan from public.subscriptions s
      where s.user_id = person
        and s.status in ('active', 'trialing', 'past_due')
        and ((select auth.uid()) is null or (select auth.uid()) = person)),
    'free');
$$;

revoke execute on function public.plan_of(uuid) from public, anon;
grant execute on function public.plan_of(uuid) to authenticated, service_role;

create or replace function public.listings_plan_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed int;
begin
  -- Only what people do themselves; Zouza approving a listing is never blocked.
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if new.status is distinct from 'published' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'published' then
    return new;
  end if;

  allowed := case public.plan_of(new.owner_id)
    when 'plus' then 2
    when 'pro' then 5
    when 'agency' then 50
    when 'enterprise' then 100000
    else 1
  end;

  -- One at a time per owner, or two publishes at the same moment would both pass.
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 13));
  if (select count(*) from public.listings l
        where l.owner_id = new.owner_id
          and l.id is distinct from new.id
          and l.status in ('published', 'pending_review')) >= allowed then
    raise exception 'listing_limit' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.listings_plan_cap() from public, anon, authenticated;

drop trigger if exists listings_plan_cap on public.listings;
create trigger listings_plan_cap
  before insert or update of status on public.listings
  for each row execute function public.listings_plan_cap();

-- Replaces the flat 15-photo cap from 0004; the trigger itself stays as it is.
create or replace function public.listing_images_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed int;
begin
  select case public.plan_of(l.owner_id)
      when 'plus' then 20
      when 'pro' then 20
      when 'agency' then 40
      when 'enterprise' then 40
      else 15
    end
    into allowed
    from public.listings l where l.id = new.listing_id;

  if (select count(*) from public.listing_images i where i.listing_id = new.listing_id) >= coalesce(allowed, 15) then
    raise exception 'photo_limit' using errcode = '23514';
  end if;
  return new;
end;
$$;

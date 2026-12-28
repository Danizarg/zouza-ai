-- 0016 publish checks: a listing cannot go live while Zouza is still waiting on the owner.
--
-- Apply together with (not before) the website and app builds that ask these questions: an older
-- app build cannot answer them, so its rental publishes would be refused with these errors.
--
-- Only the step into 'published' is checked. Listings that are already live stay live and can be
-- edited, so existing listings keep working. Zouza staff (service role) are never blocked.
--
-- Error messages are stable keys the clients translate:
--   confirm_max_occupants, confirm_rental_conditions, confirm_amenity_access,
--   confirm_rent_to_own, confirmations_pending

create or replace function public.listing_publish_checks()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  is_rental boolean := new.mode in ('rent', 'stay', 'live');
  rto jsonb := new.rent_to_own;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if new.status is distinct from 'published' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'published' then
    return new;
  end if;

  if is_rental and new.max_occupants is null then
    raise exception 'confirm_max_occupants' using errcode = '23514';
  end if;

  if is_rental and not new.rental_conditions_declared then
    raise exception 'confirm_rental_conditions' using errcode = '23514';
  end if;

  -- A pool, garden, gym, terrace or parking space whose access (private, shared, public, other)
  -- the owner has not stated.
  if exists (
    select 1 from jsonb_array_elements(new.amenities) a
    where coalesce(a ->> 'access', '') not in ('private', 'shared', 'public', 'other')
  ) then
    raise exception 'confirm_amenity_access' using errcode = '23514';
  end if;

  if rto is not null and (
       new.mode <> 'rent'
       or coalesce((rto ->> 'term_months')::numeric, 0) <= 0
       or coalesce((rto ->> 'purchase_price')::numeric, 0) <= 0
       or coalesce(rto #>> '{credit,type}', '') not in ('full', 'partial')
       or ((rto #>> '{credit,type}') = 'partial'
           and (rto #>> '{credit,percent}') is null
           and (rto #>> '{credit,monthly_amount}') is null)
       or new.price_monthly is null
     ) then
    raise exception 'confirm_rent_to_own' using errcode = '23514';
  end if;

  if exists (
    select 1 from jsonb_array_elements(new.confirmations) c
    where coalesce(c ->> 'status', 'open') <> 'confirmed'
  ) then
    raise exception 'confirmations_pending' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke execute on function public.listing_publish_checks() from public, anon, authenticated;

drop trigger if exists listings_publish_checks on public.listings;
create trigger listings_publish_checks
  before insert or update on public.listings
  for each row execute function public.listing_publish_checks();

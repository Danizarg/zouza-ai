-- 0015 listing details: other details ("Sonstiges"), amenities with who may use them, rental
-- conditions with the total due at move-in, maximum occupancy, rent-to-own terms, the questions
-- Zouza asks the owner before publishing, photo categories and cover, the floor plan, and
-- 20 photos on the free plan.
--
-- Safe to apply at any time: every new column is optional or has a default, existing listings
-- keep working, and nothing here blocks publishing. The publish checks are in 0016 (apply that
-- one together with the app build that asks these questions).

alter table public.listings
  -- Free text the owner or agent writes under the features. Kept in the language it was written in.
  add column if not exists other_details text,
  -- [{ kind, label?, access, access_note?, conditions?, fee?: { amount, period }, confirmed }]
  -- kind: pool | garden | gym | terrace | parking | other
  -- access: private | shared | public | other | null (null = not answered yet)
  add column if not exists amenities jsonb not null default '[]'::jsonb,
  -- Every amount on the listing is in this currency (ISO 4217).
  add column if not exists currency text not null default 'EUR',
  -- Months of rent paid before moving in (not the deposit).
  add column if not exists advance_rent_months numeric,
  -- True when those advance months include the first month's rent, so it is not counted twice.
  add column if not exists advance_includes_first_month boolean not null default true,
  -- [{ label, amount }] other one-off charges due at move-in, in `currency`.
  add column if not exists upfront_charges jsonb not null default '[]'::jsonb,
  add column if not exists rental_conditions text,
  -- Set when the owner has stated the rental conditions (an empty list of charges is a real answer).
  add column if not exists rental_conditions_declared boolean not null default false,
  add column if not exists max_occupants int,
  -- null = an ordinary rental or sale. Otherwise
  -- { term_months, purchase_price, credit: { type: full|partial, percent?, monthly_amount? },
  --   option_fee?, option_fee_credited?, conditions? }
  add column if not exists rent_to_own jsonb,
  -- Questions Zouza asked before publishing:
  -- [{ key, question, answer?, status: open|answered|confirmed, created_at }]
  add column if not exists confirmations jsonb not null default '[]'::jsonb,
  -- The language the owner wrote the listing in (BCP 47, e.g. 'de', 'es'). Translations are labelled.
  add column if not exists source_language text,
  -- The original floor plan image, shown to viewers as uploaded.
  add column if not exists floor_plan_url text,
  -- The plan Zouza read from that image: { rooms: [...], walls: [...], scale_known, approximate }.
  add column if not exists floor_plan_model jsonb,
  -- none | draft | approved. Viewers only see a 3D view the owner approved.
  add column if not exists floor_plan_model_status text not null default 'none';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'listings_currency_check') then
    alter table public.listings add constraint listings_currency_check check (currency ~ '^[A-Z]{3}$');
  end if;
  if not exists (select 1 from pg_constraint where conname = 'listings_advance_rent_check') then
    alter table public.listings add constraint listings_advance_rent_check
      check (advance_rent_months is null or (advance_rent_months >= 0 and advance_rent_months <= 24));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'listings_max_occupants_check') then
    alter table public.listings add constraint listings_max_occupants_check
      check (max_occupants is null or max_occupants between 1 and 50);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'listings_json_shapes_check') then
    alter table public.listings add constraint listings_json_shapes_check check (
      jsonb_typeof(amenities) = 'array'
      and jsonb_typeof(upfront_charges) = 'array'
      and jsonb_typeof(confirmations) = 'array'
      and (rent_to_own is null or jsonb_typeof(rent_to_own) = 'object')
      and (floor_plan_model is null or jsonb_typeof(floor_plan_model) = 'object'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'listings_floor_plan_status_check') then
    alter table public.listings add constraint listings_floor_plan_status_check
      check (floor_plan_model_status in ('none', 'draft', 'approved'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'listings_text_lengths_check') then
    alter table public.listings add constraint listings_text_lengths_check check (
      coalesce(length(other_details), 0) <= 4000
      and coalesce(length(rental_conditions), 0) <= 4000);
  end if;
end $$;

-- Owners write these columns themselves (0003 grants column by column).
grant insert (other_details, amenities, currency, advance_rent_months, advance_includes_first_month,
              upfront_charges, rental_conditions, rental_conditions_declared, max_occupants,
              rent_to_own, confirmations, source_language, floor_plan_url, floor_plan_model,
              floor_plan_model_status),
      update (other_details, amenities, currency, advance_rent_months, advance_includes_first_month,
              upfront_charges, rental_conditions, rental_conditions_declared, max_occupants,
              rent_to_own, confirmations, source_language, floor_plan_url, floor_plan_model,
              floor_plan_model_status)
  on public.listings to authenticated;

-- Photos: what the room is (for ordering the gallery, never a property fact), which one is the
-- cover, and whether it is an AI-edited version of another photo.
alter table public.listing_images
  -- facade_view | entrance | living_room | kitchen | terrace_garden | bedroom | complex_area |
  -- pool | parking | bathroom | other
  add column if not exists category text,
  -- ai | owner: who set the category.
  add column if not exists category_source text,
  add column if not exists is_cover boolean not null default false,
  -- photo | virtually_staged | ai_redesigned. Edited images are always labelled for viewers.
  add column if not exists kind text not null default 'photo',
  -- The original photo an edited image was made from. The original is never replaced.
  add column if not exists source_image_id uuid references public.listing_images (id) on delete set null,
  add column if not exists edit_prompt text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'listing_images_category_check') then
    alter table public.listing_images add constraint listing_images_category_check check (
      category is null or category in ('facade_view', 'entrance', 'living_room', 'kitchen',
        'terrace_garden', 'bedroom', 'complex_area', 'pool', 'parking', 'bathroom', 'other'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'listing_images_category_source_check') then
    alter table public.listing_images add constraint listing_images_category_source_check
      check (category_source is null or category_source in ('ai', 'owner'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'listing_images_kind_check') then
    alter table public.listing_images add constraint listing_images_kind_check
      check (kind in ('photo', 'virtually_staged', 'ai_redesigned'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'listing_images_edit_check') then
    alter table public.listing_images add constraint listing_images_edit_check
      check (kind = 'photo' or source_image_id is not null);
  end if;
end $$;

create unique index if not exists listing_images_one_cover on public.listing_images (listing_id) where is_cover;

-- Free plan: 20 photos (was 15). Only real photos count; a labelled AI-edited version of a photo
-- does not take a photo slot. Plan numbers match lib/billing/plans.ts.
create or replace function public.listing_images_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  allowed int;
begin
  if new.kind is distinct from 'photo' then
    return new;
  end if;
  select case public.plan_of(l.owner_id)
      when 'plus' then 20
      when 'pro' then 20
      when 'agency' then 40
      when 'enterprise' then 40
      else 20
    end
    into allowed
    from public.listings l where l.id = new.listing_id;

  if (select count(*) from public.listing_images i
        where i.listing_id = new.listing_id and i.kind = 'photo') >= coalesce(allowed, 20) then
    raise exception 'photo_limit' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- AI-edited images (virtual staging, redesign) are a Pro-and-above feature. The website route
-- checks the plan before it makes one; this stops anyone inserting one by hand.
create or replace function public.listing_images_edit_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;
  if new.kind = 'photo' then
    return new;
  end if;
  if (select public.plan_of(l.owner_id) from public.listings l where l.id = new.listing_id)
       not in ('pro', 'agency', 'enterprise') then
    raise exception 'plan_required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.listing_images s
                  where s.id = new.source_image_id and s.listing_id = new.listing_id) then
    raise exception 'edit_source_missing' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.listing_images_edit_guard() from public, anon, authenticated;

drop trigger if exists listing_images_edit_guard on public.listing_images;
create trigger listing_images_edit_guard
  before insert or update of kind, source_image_id on public.listing_images
  for each row execute function public.listing_images_edit_guard();

-- Gallery order and cover in one step (a half-saved order, or two covers, can't happen). `ordered`
-- is the photo ids first to last; `labels` the room labels in the same order, null to keep.
-- Which image is an AI edit, and of what, can't be changed after it is added.
create or replace function public.arrange_listing_images(target uuid, ordered uuid[], cover uuid default null, labels text[] default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.listings l where l.id = target and l.owner_id = (select auth.uid()) and l.status <> 'removed') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  update public.listing_images set is_cover = false where listing_id = target and is_cover;
  update public.listing_images i
     set sort_order = o.position - 1,
         is_cover = i.id = cover,
         category_source = case when labels[o.position] is distinct from i.category and labels[o.position] is not null then 'ai' else i.category_source end,
         category = coalesce(labels[o.position], i.category)
    from unnest(ordered) with ordinality as o(id, position)
   where i.id = o.id and i.listing_id = target;
end;
$$;
revoke execute on function public.arrange_listing_images(uuid, uuid[], uuid, text[]) from public, anon;
grant execute on function public.arrange_listing_images(uuid, uuid[], uuid, text[]) to authenticated;

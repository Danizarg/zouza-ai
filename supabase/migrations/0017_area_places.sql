-- 0017 area places: what is around an area (schools, supermarkets, transport...), looked up once
-- from OpenStreetMap and shared by everyone. The free lookup service can't answer every search
-- live, so each answer is kept here and refreshed after 90 days.
--
-- Public information about places, keyed by a position rounded to about 100 m. Nothing about
-- listings, owners or searches. Anyone can read it; only the website's server writes it.
create table if not exists public.area_places (
  -- "39.470,-0.376"
  area text not null check (area ~ '^-?[0-9]{1,2}\.[0-9]{3},-?[0-9]{1,3}\.[0-9]{3}$'),
  category text not null check (category in ('school', 'supermarket', 'park', 'transit', 'healthcare', 'food', 'beach')),
  -- [{ id, name, point: { lat, lng } }], nearest first. An empty list means none within 5 km.
  places jsonb not null check (jsonb_typeof(places) = 'array'),
  checked_at timestamptz not null default now(),
  primary key (area, category)
);

alter table public.area_places enable row level security;
drop policy if exists "Area places are public" on public.area_places;
create policy "Area places are public" on public.area_places for select using (true);
revoke insert, update, delete on public.area_places from anon, authenticated;
-- Said out loud: Supabase no longer gives new tables to the website and app by itself.
grant select on public.area_places to anon, authenticated;
grant select, insert, update, delete on public.area_places to service_role;

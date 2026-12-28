-- 0019 verification: identity, ownership and authorization as three separate checks per listing,
-- the private documents behind them, and a manual review by Zouza staff.
--
-- Passing one check says nothing about the others: an identity check proves who someone is, not
-- that they own the home. A verified badge comes only from a check a reviewer (or, later, a
-- provider through the service role) has passed. Nobody can write a result directly: owners go
-- through submit_verification(), reviewers through decide_verification(), and both are logged.

-- ---------------------------------------------------------------- staff
create table if not exists public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('reviewer', 'admin')),
  created_at timestamptz not null default now()
);
alter table public.staff enable row level security;
drop policy if exists "Staff see their own role" on public.staff;
create policy "Staff see their own role" on public.staff for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.staff from anon, authenticated;
revoke select on public.staff from anon;
-- Said out loud: Supabase no longer gives new tables to the website and app by itself.
grant select on public.staff to authenticated;
grant select, insert, update, delete on public.staff to service_role;

create or replace function public.is_reviewer()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.staff s where s.user_id = (select auth.uid())); $$;
revoke execute on function public.is_reviewer() from public, anon;
grant execute on function public.is_reviewer() to authenticated, service_role;

-- ---------------------------------------------------------------- listing fields
-- Who is listing: the owner, or an agent acting for the owner (then authorization is needed too).
alter table public.listings add column if not exists lister_type text not null default 'owner';
-- Set only by a passed authorization check. Not granted to clients.
alter table public.listings add column if not exists verified_authorization boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'listings_lister_type_check') then
    alter table public.listings add constraint listings_lister_type_check check (lister_type in ('owner', 'agent'));
  end if;
end $$;
grant insert (lister_type), update (lister_type) on public.listings to authenticated;

-- ---------------------------------------------------------------- checks
create table if not exists public.verification_checks (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  kind text not null check (kind in ('identity', 'ownership', 'authorization')),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'in_review', 'needs_info', 'passed', 'failed', 'expired')),
  -- 'manual', or a provider's name once one is connected.
  method text not null default 'manual',
  provider_reference text,
  -- What the owner is told ("the registry extract is older than three months").
  message text check (coalesce(length(message), 0) <= 1000),
  reviewer_id uuid references auth.users (id) on delete set null,
  submitted_at timestamptz,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (listing_id, kind)
);
create index if not exists verification_checks_queue_idx on public.verification_checks (submitted_at) where status in ('submitted', 'in_review');

create table if not exists public.verification_events (
  id bigint generated always as identity primary key,
  check_id uuid not null references public.verification_checks (id) on delete cascade,
  actor_id uuid,
  from_status text,
  to_status text not null,
  message text,
  created_at timestamptz not null default now()
);
create index if not exists verification_events_check_idx on public.verification_events (check_id);

-- The engagement form ("Auftragsformular"): who owns the home, which agency acts, what it may do.
create table if not exists public.listing_authorizations (
  listing_id uuid primary key references public.listings (id) on delete cascade,
  owner_details jsonb not null default '{}'::jsonb check (jsonb_typeof(owner_details) = 'object'),
  agency_details jsonb not null default '{}'::jsonb check (jsonb_typeof(agency_details) = 'object'),
  authority jsonb not null default '{}'::jsonb check (jsonb_typeof(authority) = 'object'),
  property_details jsonb not null default '{}'::jsonb check (jsonb_typeof(property_details) = 'object'),
  updated_at timestamptz not null default now(),
  check (pg_column_size(owner_details) + pg_column_size(agency_details) + pg_column_size(authority) + pg_column_size(property_details) < 20000)
);

create table if not exists public.verification_documents (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings (id) on delete cascade,
  kind text not null check (kind in ('id_document', 'land_registry', 'authorization_form')),
  -- '<user id>/<listing id>/<random>.<ext>' in the private bucket below.
  path text not null unique,
  file_name text not null check (length(file_name) <= 200),
  uploaded_at timestamptz not null default now()
);
create index if not exists verification_documents_listing_idx on public.verification_documents (listing_id);

create or replace function public.owns_listing(target uuid)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.listings l where l.id = target and l.owner_id = (select auth.uid())); $$;
revoke execute on function public.owns_listing(uuid) from public, anon;
grant execute on function public.owns_listing(uuid) to authenticated, service_role;

alter table public.verification_checks enable row level security;
alter table public.verification_events enable row level security;
alter table public.listing_authorizations enable row level security;
alter table public.verification_documents enable row level security;

drop policy if exists "Owner and reviewers read checks" on public.verification_checks;
create policy "Owner and reviewers read checks" on public.verification_checks
  for select to authenticated using (public.owns_listing(listing_id) or public.is_reviewer());
drop policy if exists "Reviewers read the log" on public.verification_events;
create policy "Reviewers read the log" on public.verification_events
  for select to authenticated using (public.is_reviewer());
drop policy if exists "Owner and reviewers read authorizations" on public.listing_authorizations;
create policy "Owner and reviewers read authorizations" on public.listing_authorizations
  for select to authenticated using (public.owns_listing(listing_id) or public.is_reviewer());
drop policy if exists "Owner writes the authorization" on public.listing_authorizations;
create policy "Owner writes the authorization" on public.listing_authorizations
  for insert to authenticated with check (public.owns_listing(listing_id));
drop policy if exists "Owner edits the authorization" on public.listing_authorizations;
create policy "Owner edits the authorization" on public.listing_authorizations
  for update to authenticated using (public.owns_listing(listing_id)) with check (public.owns_listing(listing_id));
drop policy if exists "Owner and reviewers read documents" on public.verification_documents;
create policy "Owner and reviewers read documents" on public.verification_documents
  for select to authenticated using (public.owns_listing(listing_id) or public.is_reviewer());
drop policy if exists "Owner adds documents" on public.verification_documents;
create policy "Owner adds documents" on public.verification_documents
  for insert to authenticated with check (
    public.owns_listing(listing_id)
    and path like (select auth.uid())::text || '/' || listing_id::text || '/%');
drop policy if exists "Owner removes documents" on public.verification_documents;
create policy "Owner removes documents" on public.verification_documents
  for delete to authenticated using (public.owns_listing(listing_id));

revoke all on public.verification_checks, public.verification_events, public.listing_authorizations, public.verification_documents from anon;
revoke insert, update, delete on public.verification_checks, public.verification_events from authenticated;
revoke update on public.verification_documents from authenticated;
grant select on public.verification_checks, public.verification_events to authenticated;
grant select, insert, update, delete on public.listing_authorizations to authenticated;
grant select, insert, delete on public.verification_documents to authenticated;
grant select, insert, update, delete on public.verification_checks, public.verification_events, public.listing_authorizations, public.verification_documents to service_role;

-- A listing under review may still be a draft: reviewers can read it for as long as it is.
drop policy if exists "Reviewers read listings under review" on public.listings;
create policy "Reviewers read listings under review" on public.listings
  for select to authenticated using (
    (select public.is_reviewer()) and exists (
      select 1 from public.verification_checks c where c.listing_id = listings.id and c.status in ('submitted', 'in_review')));

-- What a check rests on can't change while it is being reviewed or after it passed.
create or replace function public.verification_evidence_lock()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  target uuid := case when tg_op = 'DELETE' then old.listing_id else new.listing_id end;
  needed text := 'authorization';
begin
  if tg_table_name = 'verification_documents' then
    needed := case (case when tg_op = 'DELETE' then old.kind else new.kind end)
      when 'id_document' then 'identity' when 'land_registry' then 'ownership' else 'authorization' end;
  end if;
  -- Deleting the whole listing takes its evidence with it.
  if tg_op = 'DELETE' and not exists (select 1 from public.listings l where l.id = target) then
    return old;
  end if;
  if (select auth.uid()) is not null and exists (
    select 1 from public.verification_checks c
     where c.listing_id = target and c.kind = needed and c.status in ('submitted', 'in_review', 'passed')) then
    raise exception 'verification_locked' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke execute on function public.verification_evidence_lock() from public, anon, authenticated;
drop trigger if exists verification_documents_lock on public.verification_documents;
create trigger verification_documents_lock before insert or delete on public.verification_documents
  for each row execute function public.verification_evidence_lock();
drop trigger if exists listing_authorizations_lock on public.listing_authorizations;
create trigger listing_authorizations_lock before insert or update or delete on public.listing_authorizations
  for each row execute function public.verification_evidence_lock();

-- ---------------------------------------------------------------- owner submits
create or replace function public.submit_verification(target uuid, check_kind text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  current public.verification_checks;
  document text := case check_kind when 'identity' then 'id_document' when 'ownership' then 'land_registry' when 'authorization' then 'authorization_form' end;
  result uuid;
begin
  if me is null or not public.owns_listing(target) then raise exception 'not_allowed' using errcode = '42501'; end if;
  if document is null then raise exception 'bad_kind' using errcode = '22023'; end if;
  if not exists (select 1 from public.verification_documents d where d.listing_id = target and d.kind = document) then
    raise exception 'document_missing' using errcode = '23514';
  end if;
  if check_kind = 'authorization' and not exists (
    select 1 from public.listing_authorizations a where a.listing_id = target
      and coalesce(a.owner_details ->> 'name', '') <> '' and coalesce(a.agency_details ->> 'name', '') <> ''
      and coalesce(a.authority ->> 'scope', '') <> '' and coalesce(a.property_details ->> 'address', '') <> '') then
    raise exception 'form_incomplete' using errcode = '23514';
  end if;
  select * into current from public.verification_checks c where c.listing_id = target and c.kind = check_kind for update;
  if current.status in ('submitted', 'in_review', 'passed') then raise exception 'already_submitted' using errcode = '23514'; end if;
  insert into public.verification_checks (listing_id, kind, status, submitted_at)
  values (target, check_kind, 'submitted', now())
  on conflict (listing_id, kind) do update
    set status = 'submitted', submitted_at = now(), decided_at = null, reviewer_id = null, message = null
  returning id into result;
  insert into public.verification_events (check_id, actor_id, from_status, to_status) values (result, me, current.status, 'submitted');
  return result;
end;
$$;

-- ---------------------------------------------------------------- reviewer decides
create or replace function public.decide_verification(target_check uuid, new_status text, note text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
  c public.verification_checks;
  owner uuid;
begin
  if not public.is_reviewer() then raise exception 'not_allowed' using errcode = '42501'; end if;
  if new_status not in ('in_review', 'needs_info', 'passed', 'failed') then raise exception 'bad_status' using errcode = '22023'; end if;
  select * into c from public.verification_checks where id = target_check for update;
  if c.id is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  select l.owner_id into owner from public.listings l where l.id = c.listing_id;
  if owner = me then raise exception 'own_listing' using errcode = '42501'; end if;
  -- A passed check can still be withdrawn; a draft can't be decided.
  if c.status not in ('submitted', 'in_review') and not (c.status = 'passed' and new_status = 'failed') then
    raise exception 'not_submitted' using errcode = '23514';
  end if;
  if new_status in ('needs_info', 'failed') and coalesce(trim(note), '') = '' then
    raise exception 'reason_required' using errcode = '23514';
  end if;
  update public.verification_checks
     set status = new_status, message = nullif(trim(note), ''), reviewer_id = me,
         decided_at = case when new_status = 'in_review' then null else now() end
   where id = c.id;
  insert into public.verification_events (check_id, actor_id, from_status, to_status, message) values (c.id, me, c.status, new_status, nullif(trim(note), ''));
end;
$$;

revoke execute on function public.submit_verification(uuid, text) from public, anon;
revoke execute on function public.decide_verification(uuid, text, text) from public, anon;
grant execute on function public.submit_verification(uuid, text) to authenticated;
grant execute on function public.decide_verification(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------- badges follow the checks
create or replace function public.verification_badges()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare ok boolean := new.status = 'passed';
begin
  update public.listings l set
    verified_owner = case when new.kind = 'identity' then ok else l.verified_owner end,
    verified_property = case when new.kind = 'ownership' then ok else l.verified_property end,
    verified_authorization = case when new.kind = 'authorization' then ok else l.verified_authorization end,
    last_verified_at = case when ok then now() else l.last_verified_at end
  where l.id = new.listing_id;
  return new;
end;
$$;
revoke execute on function public.verification_badges() from public, anon, authenticated;
drop trigger if exists verification_badges on public.verification_checks;
create trigger verification_badges after insert or update of status on public.verification_checks
  for each row execute function public.verification_badges();

-- A different home, or a different kind of lister, needs checking again.
create or replace function public.verification_reset()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then return new; end if;
  if new.address_area is distinct from old.address_area or new.city is distinct from old.city
     or new.country is distinct from old.country or new.property_type is distinct from old.property_type
     or new.lister_type is distinct from old.lister_type then
    update public.verification_checks set status = 'expired', decided_at = now()
     where listing_id = new.id and kind in ('ownership', 'authorization') and status in ('submitted', 'in_review', 'passed');
  end if;
  return new;
end;
$$;
revoke execute on function public.verification_reset() from public, anon, authenticated;
drop trigger if exists listings_verification_reset on public.listings;
create trigger listings_verification_reset after update on public.listings
  for each row execute function public.verification_reset();

-- ---------------------------------------------------------------- private documents
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification-docs', 'verification-docs', false, 10485760, '{application/pdf,image/jpeg,image/png}')
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Owners add verification documents" on storage.objects;
create policy "Owners add verification documents" on storage.objects
  for insert to authenticated with check (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Owners and reviewers read verification documents" on storage.objects;
create policy "Owners and reviewers read verification documents" on storage.objects
  for select to authenticated using (bucket_id = 'verification-docs' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_reviewer()));
-- Only files nothing refers to any more: the document row goes first, and that is locked during review.
drop policy if exists "Owners remove unused verification documents" on storage.objects;
create policy "Owners remove unused verification documents" on storage.objects
  for delete to authenticated using (
    bucket_id = 'verification-docs' and (storage.foldername(name))[1] = (select auth.uid())::text
    and not exists (select 1 from public.verification_documents d where d.path = name));

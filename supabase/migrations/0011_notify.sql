-- 0011 email alerts: after a new message, viewing request, report or contact form, tell the
-- `notify` Edge Function which row it was. Does nothing until private.notify_config holds the
-- function's address and secret, and never stops the insert itself.
--
-- After applying, run once in the SQL editor with your own long random secret (the same value
-- as the function's NOTIFY_SECRET; never commit it):
--   insert into private.notify_config (url, secret)
--   values ('https://<project-ref>.supabase.co/functions/v1/notify', '<secret>')
--   on conflict (id) do update set url = excluded.url, secret = excluded.secret;

create extension if not exists pg_net;
create schema if not exists private;

create table private.notify_config (
  id boolean primary key default true check (id),
  url text not null,
  secret text not null
);
revoke all on private.notify_config from public, anon, authenticated;

create or replace function private.notify_new_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare cfg private.notify_config;
begin
  select * into cfg from private.notify_config;
  if found then
    perform net.http_post(
      url := cfg.url,
      body := jsonb_build_object('table', tg_table_name, 'id', new.id),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', cfg.secret));
  end if;
  return new;
exception when others then
  raise warning 'notify skipped: %', sqlerrm;
  return new;
end $$;

create trigger messages_notify after insert on public.messages
  for each row execute function private.notify_new_row();
create trigger viewing_requests_notify after insert on public.viewing_requests
  for each row execute function private.notify_new_row();
create trigger reports_notify after insert on public.reports
  for each row execute function private.notify_new_row();
create trigger contact_submissions_notify after insert on public.contact_submissions
  for each row execute function private.notify_new_row();

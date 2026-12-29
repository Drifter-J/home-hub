-- Google Calendar sync.
--
-- One Google account, with both people's calendars shared to it, is connected to the hub.
-- The Google sign-in is kept encrypted in Supabase Vault. Phones and the wall can't read any table
-- here except google_status, which only says whether the sync is working.
--
-- How a change travels:
--   hub to Google: a trigger notes each plan a person changes in google_outbox, and the sync sends it.
--   Google to hub: the sync reads both calendars and saves the result with google_apply.

create extension if not exists supabase_vault with schema vault;
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------------------------------
-- What a plan knows about Google
-- ---------------------------------------------------------------------------------------------
alter table public.plans
  -- Someone in the household has not accepted yet.
  add column tentative boolean not null default false,
  -- Empty until the plan is in Google. 'open': change anything here. 'repeat': one day of a repeating plan,
  -- so whose it is can't change here. 'locked': change it in Google.
  add column google text check (google in ('open', 'repeat', 'locked'));

-- ---------------------------------------------------------------------------------------------
-- Tables only the sync can use. No grants to phones, and row security with no rules as a second lock.
-- ---------------------------------------------------------------------------------------------
create table public.google_connection (
  id boolean primary key default true check (id),
  -- Proves that the answer from Google belongs to a connection someone here started.
  state_hash text,
  state_expires timestamptz,
  -- Only one sync runs at a time. It lapses by itself if a run dies.
  busy_until timestamptz
);
insert into public.google_connection default values;

create table public.google_calendars (
  person text primary key check (person in ('meldee', 'jaye')),
  calendar_id text not null unique
);

-- Which Google event each plan is. Kept after a plan is deleted, until Google has been told.
create table public.google_links (
  plan_id text primary key,
  event_key text not null,
  calendar_id text not null,
  event_id text not null
);

create table public.google_outbox (
  plan_id text primary key,
  changed_by text not null check (changed_by in ('meldee', 'jaye')),
  -- Goes up with every change, so a newer change made while one is being sent is not lost.
  version bigint generated always as identity,
  tries integer not null default 0
);

alter table public.google_connection enable row level security;
alter table public.google_calendars enable row level security;
alter table public.google_links enable row level security;
alter table public.google_outbox enable row level security;
revoke all on public.google_connection, public.google_calendars, public.google_links, public.google_outbox
  from public, anon, authenticated;
grant select, insert, update, delete
  on public.google_connection, public.google_calendars, public.google_links, public.google_outbox to service_role;

-- ---------------------------------------------------------------------------------------------
-- Whether the sync is working. Holds no addresses and nothing from Google.
-- ---------------------------------------------------------------------------------------------
create table public.google_status (
  id boolean primary key default true check (id),
  connected boolean not null default false,
  -- Both calendars have been picked, so plans are syncing.
  ready boolean not null default false,
  synced_at timestamptz,
  problem text check (problem in ('signed_out', 'calendar_missing', 'failed'))
);
insert into public.google_status default values;
alter table public.google_status enable row level security;
revoke all on public.google_status from public, anon, authenticated;
grant select on public.google_status to authenticated;
grant select, update on public.google_status to service_role;
create policy "People see whether Google is working" on public.google_status for select to authenticated
  using ((select private.is_person()));

-- ---------------------------------------------------------------------------------------------
-- Noting what people change
-- ---------------------------------------------------------------------------------------------
create function private.google_lock() returns void
language sql set search_path = ''
as $$ select pg_advisory_xact_lock(hashtext('home-hub-google-plans')) $$;

-- Only the sync decides these two columns, whatever a phone sends.
create function private.plans_keep_google_columns() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.tentative := false;
    new.google := null;
  else
    new.tentative := old.tentative;
    new.google := old.google;
  end if;
  return new;
end;
$$;
create trigger plans_keep_google_columns before insert or update on public.plans
  for each row execute function private.plans_keep_google_columns();

create function private.plans_note_for_google() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  -- Empty for the sync's own changes, and for throwaway test accounts, whose plans must never reach Google.
  who text := (select role from public.members where user_id = (select auth.uid()) and not test);
begin
  if who is null or who not in ('meldee', 'jaye') then
    return null;
  end if;
  if tg_op = 'UPDATE'
    and (old.owner, old.title, old.date, old.start_min, old.end_min)
      is not distinct from (new.owner, new.title, new.date, new.start_min, new.end_min) then
    return null;
  end if;
  perform private.google_lock();
  delete from public.google_outbox where plan_id = coalesce(new.id, old.id);
  insert into public.google_outbox (plan_id, changed_by) values (coalesce(new.id, old.id), who);
  return null;
end;
$$;
create trigger plans_note_for_google after insert or update or delete on public.plans
  for each row execute function private.plans_note_for_google();

revoke all on function private.google_lock(), private.plans_keep_google_columns(), private.plans_note_for_google()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- Functions for the sync only
-- ---------------------------------------------------------------------------------------------

-- Keeps one secret in the encrypted vault. An empty value removes it.
create function public.google_set_token(token text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  existing uuid := (select id from vault.secrets where name = 'google_refresh_token');
begin
  if token is null then
    delete from vault.secrets where id = existing;
  elsif existing is null then
    perform vault.create_secret(token, 'google_refresh_token');
  else
    perform vault.update_secret(existing, token);
  end if;
end;
$$;

create function public.google_get_token() returns text
language sql stable security definer set search_path = ''
as $$ select decrypted_secret from vault.decrypted_secrets where name = 'google_refresh_token' $$;

-- The timer proves itself with a random key that is made here and never leaves the database and the sync.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'google_timer_key');
create function public.google_is_timer(given text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select decrypted_secret = given from vault.decrypted_secrets where name = 'google_timer_key'), false)
$$;

create function public.google_take_turn() returns boolean
language sql security definer set search_path = ''
as $$
  with taken as (
    update public.google_connection set busy_until = now() + interval '3 minutes'
    where busy_until is null or busy_until < now()
    returning 1
  )
  select exists (select 1 from taken)
$$;

-- Queues the plans that were in the hub before Google was connected.
create function public.google_queue_existing() returns void
language sql security definer set search_path = ''
as $$
  insert into public.google_outbox (plan_id, changed_by)
  select p.id, case p.owner when 'meldee' then 'meldee' else 'jaye' end
  from public.plans p
  where p.date >= (now() at time zone 'Europe/London')::date
    and p.google is null
    and not exists (select 1 from public.google_links l where l.plan_id = p.id)
  on conflict (plan_id) do nothing
$$;

-- Saves what Google says, all at once. A plan someone has just changed here is left alone: their change
-- is sent first, and the next sync picks up the result. Rows that are already right are not written,
-- so phones and the wall only hear about real changes.
create function public.google_apply(plans jsonb, links jsonb, gone text[]) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.google_lock();

  delete from public.plans p
  where p.id = any (gone) and not exists (select 1 from public.google_outbox o where o.plan_id = p.id);
  delete from public.google_links l
  where l.plan_id = any (gone) and not exists (select 1 from public.google_outbox o where o.plan_id = l.plan_id);

  insert into public.plans as p (id, owner, title, date, start_min, end_min, tentative, google)
  select r.id, r.owner, r.title, r.date, r.start_min, r.end_min, r.tentative, r.google
  from jsonb_to_recordset(plans)
    as r (id text, owner text, title text, date date, start_min int, end_min int, tentative boolean, google text)
  where not exists (select 1 from public.google_outbox o where o.plan_id = r.id)
  on conflict (id) do update set
    owner = excluded.owner, title = excluded.title, date = excluded.date, start_min = excluded.start_min,
    end_min = excluded.end_min, tentative = excluded.tentative, google = excluded.google
  where (p.owner, p.title, p.date, p.start_min, p.end_min, p.tentative, p.google)
    is distinct from (excluded.owner, excluded.title, excluded.date, excluded.start_min, excluded.end_min,
      excluded.tentative, excluded.google);

  insert into public.google_links as l (plan_id, event_key, calendar_id, event_id)
  select r.plan_id, r.event_key, r.calendar_id, r.event_id
  from jsonb_to_recordset(links) as r (plan_id text, event_key text, calendar_id text, event_id text)
  where not exists (select 1 from public.google_outbox o where o.plan_id = r.plan_id)
  on conflict (plan_id) do update set
    event_key = excluded.event_key, calendar_id = excluded.calendar_id, event_id = excluded.event_id
  where (l.event_key, l.calendar_id, l.event_id)
    is distinct from (excluded.event_key, excluded.calendar_id, excluded.event_id);
end;
$$;

revoke all on function public.google_set_token(text), public.google_get_token(), public.google_is_timer(text),
  public.google_take_turn(), public.google_queue_existing(), public.google_apply(jsonb, jsonb, text[])
  from public, anon, authenticated;
grant execute on function public.google_set_token(text), public.google_get_token(), public.google_is_timer(text),
  public.google_take_turn(), public.google_queue_existing(), public.google_apply(jsonb, jsonb, text[])
  to service_role;

-- ---------------------------------------------------------------------------------------------
-- Every two minutes, once connected, look for changes made in Google.
-- ---------------------------------------------------------------------------------------------
select cron.schedule('google-calendar-sync', '*/2 * * * *', $cron$
  select net.http_post(
    url := 'https://itgkcgwrtsdafnnbuwvc.supabase.co/functions/v1/google',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-timer-key',
      (select decrypted_secret from vault.decrypted_secrets where name = 'google_timer_key')),
    body := '{"action": "sync"}'::jsonb,
    timeout_milliseconds := 60000
  )
  where exists (select 1 from public.google_status where ready and problem is distinct from 'signed_out')
$cron$);

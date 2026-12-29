-- Google Calendar sync: three fixes from the review of the first version.

-- ---------------------------------------------------------------------------------------------
-- 1. Plan changes are only noted while plans are syncing.
--
-- They used to be noted from the day the tables were made. Connecting weeks later then sent every
-- plan changed since, past ones included, with invitations for the ones for both. Plans from today
-- onward are still queued when the calendars are chosen, by google_queue_existing.
-- ---------------------------------------------------------------------------------------------
create or replace function private.plans_note_for_google() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  -- Empty for the sync's own changes, and for throwaway test accounts, whose plans must never reach Google.
  who text := (select role from public.members where user_id = (select auth.uid()) and not test);
begin
  if who is null or who not in ('meldee', 'jaye') then
    return null;
  end if;
  if not exists (select 1 from public.google_status where ready) then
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

-- What was noted before anyone connected.
delete from public.google_outbox where not exists (select 1 from public.google_status where ready);

-- ---------------------------------------------------------------------------------------------
-- 2. A phone waits for the sync before it touches a plan, not after.
--
-- google_apply takes the lock and then changes plans. A phone changed its plan first and took the
-- lock afterwards, in plans_note_for_google, so the two could each hold what the other was waiting
-- for, and the database stopped one of them. Taking the lock before any row keeps them in one order.
-- ---------------------------------------------------------------------------------------------
create function private.plans_wait_for_google() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is not null then
    perform private.google_lock();
  end if;
  return null;
end;
$$;
create trigger plans_wait_for_google before insert or update or delete on public.plans
  for each statement execute function private.plans_wait_for_google();
revoke all on function private.plans_wait_for_google() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3. Disconnecting only takes away the plans that connecting again brings back.
--
-- The sync reads a month back. Older plans that were in Google used to be deleted from the hub with
-- the rest and never came back. They now stay, as ordinary plans of the hub's own.
-- ---------------------------------------------------------------------------------------------
create function public.google_forget(keep_before date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.google_lock();
  delete from public.plans p
  where p.date >= keep_before and exists (select 1 from public.google_links l where l.plan_id = p.id);
  update public.plans set tentative = false, google = null where tentative or google is not null;
  delete from public.google_links where true;
end;
$$;
revoke all on function public.google_forget(date) from public, anon, authenticated;
grant execute on function public.google_forget(date) to service_role;

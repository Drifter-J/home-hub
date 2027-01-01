-- Deleting an account, and what happens to what the two of you share.
--
-- Someone who leaves takes with them their sign-in, their own to-dos and their own plans. What is shared stays for
-- the person who remains: expenses, payments and groups, plans for both, and the shopping list. When the last
-- person leaves, everything goes, the wall's account included.
--
-- Syncing needs both calendars, so Google is disconnected whoever leaves. Unlike google_forget, the plans that came
-- from Google and aren't the leaver's stay here, as ordinary plans: nobody is left to connect it again and bring
-- them back. Nothing is deleted from Google Calendar itself.
--
-- It all happens in one go or not at all. Only the `account` server function can run it, after checking who asks.

-- `everything` is what the person was told would happen. If the other person has left or joined since, it stops
-- with 55000 instead of deleting more, or less, than they agreed to.
create function public.delete_account(who uuid, everything boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  leaver text;
  is_test boolean;
  is_last boolean;
begin
  -- Two people leaving at the same moment take turns, so the second knows they are the last.
  perform pg_advisory_xact_lock(hashtext('home-hub-leaving'));

  select m.role, m.test into leaver, is_test from public.members m where m.user_id = who;
  if leaver is null or leaver not in ('meldee', 'jaye') then
    raise exception 'Only a person can delete their account' using errcode = '42501';
  end if;

  -- A throwaway test account plays a real person's role, so it must never take that person's things with it.
  if is_test then
    delete from auth.users where id = who;
    return;
  end if;

  is_last := not exists (
    select 1 from public.members m where m.role in ('meldee', 'jaye') and not m.test and m.user_id <> who);
  if everything is distinct from is_last then
    raise exception 'The household has changed' using errcode = '55000';
  end if;

  -- The sync takes this lock before it changes plans.
  perform private.google_lock();
  perform public.google_set_token(null);
  update public.google_status set connected = false, ready = false, synced_at = null, problem = null where id;
  update public.google_connection set state_hash = null, state_expires = null where id;
  delete from public.google_calendars where true;
  delete from public.google_outbox where true;
  delete from public.google_links where true;

  if is_last then
    delete from public.todos where true;
    delete from public.plans where true;
    delete from public.money where true;
    delete from public.groups where true;
    delete from public.daily_quote where true;
    update public.settings set wall_times = default, wake_minutes = default where id;
    delete from auth.users u using public.members m where m.user_id = u.id and m.role = 'wall' and not m.test;
  else
    delete from public.todos where list = leaver;
    delete from public.plans where owner = leaver;
    update public.plans set tentative = false, google = null where tentative or google is not null;
  end if;

  -- Takes the member row and every sign-in with it. Money they added stays, and no longer says who added it.
  delete from auth.users where id = who;
end;
$$;
revoke all on function public.delete_account(uuid, boolean) from public, anon, authenticated;
grant execute on function public.delete_account(uuid, boolean) to service_role;

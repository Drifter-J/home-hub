-- Who may be who is decided per account, by whoever runs the household, not by the account itself.
--
-- Before: any signed-in account could take any role that was still free. Now an account may only
-- take the role written into its app metadata as `home_role`. Accounts can't change their own app
-- metadata, only the secret key can: `npm run allow-role -- <email> <meldee|jaye|wall>`.
--
-- Also: one account per role is now a database rule, not just something claim_role checks.
-- Throwaway test accounts are marked `test` and sit outside that rule, so the tests can still
-- play Jaye or the wall next to the real ones.

alter table public.members add column test boolean not null default false;

create unique index members_one_account_per_role on public.members (role) where not test;

create or replace function public.claim_role(wanted text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '28000';
  end if;
  if wanted is null or wanted not in ('meldee', 'jaye', 'wall') then
    raise exception 'Unknown role' using errcode = '22023';
  end if;
  if exists (select 1 from public.members where user_id = me) then
    raise exception 'This account already has a role' using errcode = '23505';
  end if;
  if (select raw_app_meta_data ->> 'home_role' from auth.users where id = me) is distinct from wanted then
    raise exception 'This account is not allowed that role' using errcode = '42501';
  end if;
  -- Stops two accounts claiming the same role at the same moment. The unique index backs this up.
  perform pg_advisory_xact_lock(hashtext('home-hub-claim-' || wanted));
  if exists (select 1 from public.members where role = wanted and not test) then
    raise exception 'Someone else already has that role' using errcode = '23505';
  end if;
  insert into public.members (user_id, role) values (me, wanted);
  return wanted;
end;
$$;
revoke all on function public.claim_role(text) from public, anon;
grant execute on function public.claim_role(text) to authenticated;

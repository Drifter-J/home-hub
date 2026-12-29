-- Home hub: tables, and the locks that keep them to the household.
--
-- Three kinds of account exist: 'meldee' and 'jaye' (full use) and 'wall' (view only, never Money).
-- Sign-ups are switched off in the project, so the only accounts are ones made by hand in the dashboard.
-- Nothing is readable or writable without a rule below that allows it.

-- Helpers live in a schema the Data API does not expose.
create schema if not exists private;

-- ---------------------------------------------------------------------------------------------
-- Members: which account is which person
-- ---------------------------------------------------------------------------------------------
create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('meldee', 'jaye', 'wall')),
  created_at timestamptz not null default now()
);
alter table public.members enable row level security;

create function private.my_role() returns text
language sql stable security definer set search_path = ''
as $$ select role from public.members where user_id = (select auth.uid()) $$;

create function private.is_member() returns boolean
language sql stable security definer set search_path = ''
as $$ select private.my_role() is not null $$;

create function private.is_person() returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(private.my_role() in ('meldee', 'jaye'), false) $$;

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- A signed-in account says once who it is. Each role can be held by one account only.
create function public.claim_role(wanted text) returns text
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
  -- Stops two accounts claiming the same role at the same moment.
  perform pg_advisory_xact_lock(hashtext('home-hub-claim-' || wanted));
  if exists (select 1 from public.members where role = wanted) then
    raise exception 'Someone else already has that role' using errcode = '23505';
  end if;
  insert into public.members (user_id, role) values (me, wanted);
  return wanted;
end;
$$;
revoke all on function public.claim_role(text) from public, anon;
grant execute on function public.claim_role(text) to authenticated;

grant select on public.members to authenticated;
create policy "Members see who is who, and anyone sees their own row"
  on public.members for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_member()));
-- No insert, update or delete rule: roles change only through claim_role or the dashboard.

-- ---------------------------------------------------------------------------------------------
-- Shared timestamps
-- ---------------------------------------------------------------------------------------------
create function private.touch_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- To-dos
-- ---------------------------------------------------------------------------------------------
create table public.todos (
  id text primary key check (id ~ '^[0-9a-f]{24}$'),
  list text not null check (list in ('meldee', 'jaye', 'both', 'shopping')),
  title text not null check (char_length(title) between 1 and 200),
  due date,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.todos enable row level security;
create trigger todos_touch before update on public.todos for each row execute function private.touch_updated_at();

grant select, insert, update, delete on public.todos to authenticated;
create policy "Members and the wall read to-dos" on public.todos for select to authenticated
  using ((select private.is_member()));
create policy "People add to-dos" on public.todos for insert to authenticated
  with check ((select private.is_person()));
create policy "People change to-dos" on public.todos for update to authenticated
  using ((select private.is_person())) with check ((select private.is_person()));
create policy "People delete to-dos" on public.todos for delete to authenticated
  using ((select private.is_person()));

-- ---------------------------------------------------------------------------------------------
-- Plans
-- ---------------------------------------------------------------------------------------------
create table public.plans (
  id text primary key check (id ~ '^[0-9a-f]{24}$'),
  owner text not null check (owner in ('meldee', 'jaye', 'both')),
  title text not null check (char_length(title) between 1 and 200),
  date date not null,
  -- Minutes after midnight. Both empty for an all-day plan.
  start_min integer,
  end_min integer,
  updated_at timestamptz not null default now(),
  check (
    (start_min is null and end_min is null)
    or (start_min between 0 and 1439 and end_min between 1 and 1440 and end_min > start_min)
  )
);
alter table public.plans enable row level security;
create trigger plans_touch before update on public.plans for each row execute function private.touch_updated_at();

grant select, insert, update, delete on public.plans to authenticated;
create policy "Members and the wall read plans" on public.plans for select to authenticated
  using ((select private.is_member()));
create policy "People add plans" on public.plans for insert to authenticated
  with check ((select private.is_person()));
create policy "People change plans" on public.plans for update to authenticated
  using ((select private.is_person())) with check ((select private.is_person()));
create policy "People delete plans" on public.plans for delete to authenticated
  using ((select private.is_person()));

-- ---------------------------------------------------------------------------------------------
-- Money. The wall has no access at all. Amounts are whole pence.
-- ---------------------------------------------------------------------------------------------
create table public.money (
  id text primary key check (id ~ '^[0-9a-f]{24}$'),
  kind text not null check (kind in ('expense', 'payment')),
  date date not null,
  pence integer not null check (pence > 0 and pence < 1000000000),
  title text check (char_length(title) between 1 and 200),
  paid_by text check (paid_by in ('meldee', 'jaye')),
  share_meldee integer check (share_meldee >= 0),
  share_jaye integer check (share_jaye >= 0),
  from_person text check (from_person in ('meldee', 'jaye')),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (
    (kind = 'expense' and title is not null and paid_by is not null and from_person is null
      and share_meldee is not null and share_jaye is not null and share_meldee + share_jaye = pence)
    or (kind = 'payment' and from_person is not null and title is null and paid_by is null
      and share_meldee is null and share_jaye is null)
  )
);
alter table public.money enable row level security;
create trigger money_touch before update on public.money for each row execute function private.touch_updated_at();

grant select, insert, update, delete on public.money to authenticated;
create policy "People read money" on public.money for select to authenticated
  using ((select private.is_person()));
create policy "People add money" on public.money for insert to authenticated
  with check ((select private.is_person()));
create policy "People change money" on public.money for update to authenticated
  using ((select private.is_person())) with check ((select private.is_person()));
create policy "People delete money" on public.money for delete to authenticated
  using ((select private.is_person()));

-- ---------------------------------------------------------------------------------------------
-- Settings: one shared row
-- ---------------------------------------------------------------------------------------------
create table public.settings (
  id boolean primary key default true check (id),
  -- [{"from": 450, "to": 540}, ...] in minutes after midnight
  wall_times jsonb not null default '[{"from": 450, "to": 540}, {"from": 1050, "to": 1140}]'
    check (jsonb_typeof(wall_times) = 'array' and jsonb_array_length(wall_times) <= 12),
  wake_minutes integer not null default 10 check (wake_minutes between 1 and 240),
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;
create trigger settings_touch before update on public.settings for each row execute function private.touch_updated_at();
insert into public.settings default values;

grant select, update on public.settings to authenticated;
create policy "Members and the wall read settings" on public.settings for select to authenticated
  using ((select private.is_member()));
create policy "People change settings" on public.settings for update to authenticated
  using ((select private.is_person())) with check ((select private.is_person()));

-- ---------------------------------------------------------------------------------------------
-- Live updates, so a change on one phone reaches the other and the wall within seconds.
-- They follow the same read rules as above.
-- ---------------------------------------------------------------------------------------------
alter publication supabase_realtime add table public.todos, public.plans, public.money, public.settings;

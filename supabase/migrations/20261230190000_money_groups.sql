-- Groups keep the costs of a trip apart from the ones at home, and an entry can be in another currency.
--
-- Home is not a group here: it is every entry with no group, which is all of them so far. An entry with no
-- currency is in pounds. Older open copies of the app send neither column, so they can't move or change an
-- entry, but they show every entry in one list, in pounds.
--
-- The wall has no access, and groups are not in live updates, for the same reason as Money.
create table public.groups (
  id text primary key check (id ~ '^[0-9a-f]{24}$'),
  name text not null check (char_length(name) between 1 and 40),
  currency text not null check (currency in ('GBP', 'EUR', 'USD', 'JPY', 'KRW')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.groups enable row level security;
create trigger groups_touch before update on public.groups for each row execute function private.touch_updated_at();

revoke all on public.groups from public, anon, authenticated;
grant select, insert, update, delete on public.groups to authenticated;
create policy "People read groups" on public.groups for select to authenticated
  using ((select private.is_person()));
create policy "People add groups" on public.groups for insert to authenticated
  with check ((select private.is_person()));
create policy "People change groups" on public.groups for update to authenticated
  using ((select private.is_person())) with check ((select private.is_person()));
create policy "People delete groups" on public.groups for delete to authenticated
  using ((select private.is_person()));

-- A group with anything in it can't be deleted, even if the other phone added it a moment ago.
alter table public.money
  add column group_id text references public.groups (id) on delete restrict,
  add column currency text check (currency in ('GBP', 'EUR', 'USD', 'JPY', 'KRW'));
create index money_group_id on public.money (group_id);

-- For the tests, which use the secret key.
grant select, insert, update, delete on public.groups to service_role;

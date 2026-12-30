-- The wall's quote of the day.
--
-- The quote function fetches one short quote from API Ninjas the first time it is asked each day, and
-- keeps it here, so their free allowance is used about once a day however often the wall asks.
--
-- Only the function can use this table. No grants to phones or the wall, and row security with no
-- rules as a second lock.
create table public.daily_quote (
  -- The day in London. Being the key is what stops two requests arriving together saving two quotes.
  day date primary key,
  quote text not null check (quote <> ''),
  author text not null,
  fetched_at timestamptz not null default now()
);

alter table public.daily_quote enable row level security;
revoke all on public.daily_quote from public, anon, authenticated;
grant select, insert, update, delete on public.daily_quote to service_role;

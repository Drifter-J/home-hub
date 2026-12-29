-- Money no longer goes out as live updates.
--
-- Supabase checks row rules on new and changed rows before sending them, but it can't for deleted
-- ones, so every subscriber, the wall included, was told the id of each deleted Money entry.
-- The phones fetch everything again whenever the app comes to the front, so Money still arrives,
-- just not while both phones have the app open at once.
alter publication supabase_realtime drop table public.money;

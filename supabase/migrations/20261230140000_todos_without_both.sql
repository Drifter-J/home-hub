-- To-dos no longer have a Both list: a to-do is one person's, or an item on the shopping list.
-- Nothing was on Both when this was written. If something is by the time it runs, the new rule
-- refuses to go on and nothing changes, so no to-do is moved or lost without anyone choosing.
-- Plans are untouched: a plan can still be for both.
alter table public.todos drop constraint todos_list_check;
alter table public.todos add constraint todos_list_check check (list in ('meldee', 'jaye', 'shopping'));

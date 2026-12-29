-- The secret (admin) key is used only by tests and, later, by server jobs such as Google sync.
-- It never reaches a phone or the wall. With automatic grants switched off, it needs saying explicitly.
grant select, insert, update, delete on public.todos, public.plans, public.money, public.settings, public.members to service_role;

-- A plan must have both a start and an end, or neither (all day).
--
-- The first rule for this was not enough: a database check passes when its answer is "unknown",
-- and comparing an empty time gives exactly that. So a plan with only a start, or only an end,
-- got through. This states the rule in a way that is always yes or no.
alter table public.plans
  add constraint plans_times_both_or_neither check ((start_min is null) = (end_min is null));

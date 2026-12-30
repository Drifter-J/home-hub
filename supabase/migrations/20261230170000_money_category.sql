-- What kind of cost an expense is, when someone has chosen it. Empty means the phones guess it from the title,
-- which is what every expense saved before this does. A payment never has one.
-- Older open copies of the app don't send this column, so an expense changed on one keeps its category.
alter table public.money
  add column category text,
  add constraint money_category_check check (
    category is null
    or (kind = 'expense' and category in ('Groceries', 'Dining out', 'Entertainment', 'Bills', 'Cleaning', 'Etc'))
  );

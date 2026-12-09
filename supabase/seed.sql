-- SpendWise AI - Default System Categories Seed

insert into public.categories (workspace_id, name, type, icon, color, is_system)
values
  -- Income Categories
  (null, 'Salary', 'income', 'briefcase', '#10b981', true),
  (null, 'Freelance', 'income', 'laptop', '#059669', true),
  (null, 'Investments', 'income', 'trending-up', '#0d9488', true),
  (null, 'Rental Income', 'income', 'home', '#14b8a6', true),
  (null, 'Other Income', 'income', 'plus-circle', '#22c55e', true),

  -- Expense Categories
  (null, 'Housing & Rent', 'expense', 'home', '#6366f1', true),
  (null, 'Groceries', 'expense', 'shopping-cart', '#f59e0b', true),
  (null, 'Dining Out', 'expense', 'utensils', '#f97316', true),
  (null, 'Utilities & Internet', 'expense', 'zap', '#3b82f6', true),
  (null, 'Transportation', 'expense', 'car', '#06b6d4', true),
  (null, 'Healthcare', 'expense', 'heart-pulse', '#ef4444', true),
  (null, 'Subscriptions', 'expense', 'repeat', '#8b5cf6', true),
  (null, 'Entertainment', 'expense', 'film', '#ec4899', true),
  (null, 'Shopping', 'expense', 'shopping-bag', '#a855f7', true),
  (null, 'Education', 'expense', 'graduation-cap', '#0ea5e9', true),
  (null, 'Travel', 'expense', 'plane', '#14b8a6', true),
  (null, 'Insurance', 'expense', 'shield', '#64748b', true),
  (null, 'Other Expense', 'expense', 'tag', '#71717a', true)
on conflict do nothing;

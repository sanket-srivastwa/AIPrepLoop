-- Drop the authenticated-only policy and replace with one that also allows anon users
drop policy if exists "Users manage own interviews" on public.interviews;

create policy "Users manage own interviews" on public.interviews
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create or replace function public.migrate_anonymous_sessions(
  p_anon_id uuid,
  p_new_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.sessions
  set user_id = p_new_id
  where user_id = p_anon_id;

  update public.custom_questions
  set user_id = p_new_id
  where user_id = p_anon_id;
end;
$$;

grant execute on function public.migrate_anonymous_sessions(uuid, uuid) to authenticated;
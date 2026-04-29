create table public.custom_questions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid not null,
  question_text text not null,
  question_type text not null default 'product_sense',
  company text,
  is_public boolean not null default false,
  created_at timestamp with time zone not null default now()
);

alter table public.custom_questions enable row level security;

create policy "Users can manage own custom questions"
  on public.custom_questions for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Anyone can read public custom questions"
  on public.custom_questions for select
  to authenticated
  using (is_public = true);

create index custom_questions_user_id_idx on public.custom_questions(user_id);
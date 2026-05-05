-- Interviews table
create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  company text not null,
  role text not null default 'Product Manager',
  interview_date date not null,
  round text not null default 'Product Sense',
  created_at timestamptz not null default now()
);

alter table public.interviews enable row level security;

create policy "Users manage own interviews" on public.interviews
  for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Nudge logs
create table public.nudge_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users not null,
  interview_id uuid references public.interviews(id) on delete cascade not null,
  sent_at timestamptz not null default now(),
  days_before integer not null
);

alter table public.nudge_logs enable row level security;

create policy "Users view own nudge logs" on public.nudge_logs
  for select
  to authenticated
  using (auth.uid() = user_id);

create index idx_nudge_logs_interview on public.nudge_logs(interview_id, days_before);
create index idx_interviews_user on public.interviews(user_id);
create index idx_interviews_date on public.interviews(interview_date);

-- Email nudges opt-in flag
alter table public.profiles add column if not exists email_nudges_enabled boolean not null default true;

-- Migrate existing JSONB interviews into the new table
insert into public.interviews (user_id, company, interview_date, role, round)
select
  p.user_id,
  elem->>'company' as company,
  (elem->>'interview_date')::date as interview_date,
  coalesce(elem->>'role', 'Product Manager') as role,
  coalesce(elem->>'round', 'Product Sense') as round
from public.profiles p,
jsonb_array_elements(p.interviews) as elem
where jsonb_typeof(p.interviews) = 'array'
  and jsonb_array_length(p.interviews) > 0
  and elem->>'company' is not null
  and elem->>'interview_date' is not null
  and (elem->>'status' is null or elem->>'status' = 'active');
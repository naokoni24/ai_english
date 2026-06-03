create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  level text not null default 'elementary'
    check (level in ('elementary', 'junior')),
  avatar_name text default 'hana',
  total_sessions int default 0,
  total_stars int default 0,
  streak_days int default 0,
  last_session_at timestamptz,
  created_at timestamptz default now()
);

create table public.lesson_topics (
  id uuid primary key default gen_random_uuid(),
  title_ja text not null,
  title_en text not null,
  level text not null
    check (level in ('elementary', 'junior')),
  words jsonb not null,
  phrases jsonb not null,
  order_index int not null,
  created_at timestamptz default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  topic_id uuid references public.lesson_topics(id) on delete set null,
  level text not null
    check (level in ('elementary', 'junior')),
  phase text not null default 'greeting'
    check (phase in ('greeting', 'smalltalk', 'word_practice', 'lesson', 'goodbye')),
  lesson_step int default 1
    check (lesson_step between 1 and 5),
  messages jsonb default '[]'::jsonb,
  stars_earned int default 0,
  lesson_steps_completed int default 0,
  total_duration int,
  status text default 'active'
    check (status in ('active', 'completed', 'abandoned')),
  started_at timestamptz default now(),
  completed_at timestamptz
);

create table public.daily_usage (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  gemini_calls int default 0,
  azure_calls int default 0,
  unique (date)
);

create index sessions_user_id_idx on public.sessions(user_id);
create index sessions_topic_id_idx on public.sessions(topic_id);
create index lesson_topics_level_order_idx on public.lesson_topics(level, order_index);

alter table public.profiles enable row level security;
alter table public.lesson_topics enable row level security;
alter table public.sessions enable row level security;
alter table public.daily_usage enable row level security;

create policy "Users can view own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Users can delete own profile"
  on public.profiles
  for delete
  to authenticated
  using (auth.uid() = id);

create policy "Lesson topics are readable by everyone"
  on public.lesson_topics
  for select
  to anon, authenticated
  using (true);

create policy "Users can view own sessions"
  on public.sessions
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert own sessions"
  on public.sessions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update own sessions"
  on public.sessions
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own sessions"
  on public.sessions
  for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.daily_usage from anon, authenticated;
grant all on public.daily_usage to service_role;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  insert into public.profiles (id, display_name, level, avatar_name)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'display_name',
      new.raw_user_meta_data->>'name',
      new.raw_user_meta_data->>'full_name',
      split_part(new.email, '@', 1),
      'Guest'
    ),
    case
      when new.raw_user_meta_data->>'level' in ('elementary', 'junior')
        then new.raw_user_meta_data->>'level'
      else 'elementary'
    end,
    coalesce(new.raw_user_meta_data->>'avatar_name', 'hana')
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

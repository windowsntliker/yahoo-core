create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id           uuid primary key,
  display_name text not null default '' check (char_length(display_name) <= 30),
  avatar_url   text,
  created_at   timestamptz not null default now()
);

alter table public.profiles add column if not exists avatar_url text;

create table if not exists public.questions (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 3 and 160),
  body        text not null default '' check (char_length(body) <= 1000),
  category    text not null check (char_length(category) between 1 and 40),
  author_id   uuid not null,
  author_name text not null default 'Anônimo' check (char_length(author_name) <= 30),
  created_at  timestamptz not null default now()
);

create table if not exists public.answers (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000),
  author_id   uuid not null,
  author_name text not null default 'Anônimo' check (char_length(author_name) <= 30),
  is_best     boolean not null default false,
  created_at  timestamptz not null default now()
);

create table if not exists public.votes (
  id        uuid primary key default gen_random_uuid(),
  answer_id uuid not null references public.answers(id) on delete cascade,
  user_id   uuid not null,
  value     integer not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  unique (answer_id, user_id)
);

create index if not exists questions_created_idx on public.questions (created_at desc);
create index if not exists answers_question_idx on public.answers (question_id, created_at);
create index if not exists votes_answer_idx on public.votes (answer_id);

create or replace function public.is_question_owner(qid uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.questions
    where id = qid and author_id = auth.uid()
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.questions enable row level security;
alter table public.answers enable row level security;
alter table public.votes enable row level security;

grant select on public.profiles, public.questions, public.answers, public.votes to anon, authenticated;
grant insert, update, delete on public.questions, public.answers, public.votes to authenticated;
grant insert, update on public.profiles to authenticated;

drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles
  for select using (true);

drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles
  for insert to authenticated with check (id = auth.uid());

drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles
  for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "questions read" on public.questions;
create policy "questions read" on public.questions
  for select using (true);

drop policy if exists "questions insert own" on public.questions;
create policy "questions insert own" on public.questions
  for insert to authenticated with check (author_id = auth.uid());

drop policy if exists "questions update own" on public.questions;
create policy "questions update own" on public.questions
  for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists "questions delete own" on public.questions;
create policy "questions delete own" on public.questions
  for delete to authenticated using (author_id = auth.uid());

drop policy if exists "answers read" on public.answers;
create policy "answers read" on public.answers
  for select using (true);

drop policy if exists "answers insert own" on public.answers;
create policy "answers insert own" on public.answers
  for insert to authenticated with check (author_id = auth.uid());

drop policy if exists "answers update own or best" on public.answers;
create policy "answers update own or best" on public.answers
  for update to authenticated
  using (author_id = auth.uid() or public.is_question_owner(question_id))
  with check (author_id = auth.uid() or public.is_question_owner(question_id));

drop policy if exists "answers delete own" on public.answers;
create policy "answers delete own" on public.answers
  for delete to authenticated
  using (author_id = auth.uid() or public.is_question_owner(question_id));

drop policy if exists "votes read" on public.votes;
create policy "votes read" on public.votes
  for select using (true);

drop policy if exists "votes insert own" on public.votes;
create policy "votes insert own" on public.votes
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "votes update own" on public.votes;
create policy "votes update own" on public.votes
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "votes delete own" on public.votes;
create policy "votes delete own" on public.votes
  for delete to authenticated using (user_id = auth.uid());

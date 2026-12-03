-- Spare Minutes: quick questions about a place ("Is the library full?"), answered in one line by
-- people in the same circle who have a few minutes. Questions close after 3 hours; the app fades
-- older answers, so what you see is the current state of the place (a "live city pulse").
-- No credits change hands here (nothing to game); the open asks that fit your time are normal posts.

create table public.place_questions (
  id uuid primary key default gen_random_uuid(),
  circle_id uuid not null references public.circles (id) on delete cascade,
  asked_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  place_label text not null check (char_length(place_label) between 2 and 60),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  question text not null check (char_length(question) between 5 and 120),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '3 hours'
);
create index place_questions_circle on public.place_questions (circle_id, expires_at desc);

create table public.place_answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.place_questions (id) on delete cascade,
  answered_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  answer text not null check (char_length(answer) between 1 and 140),
  created_at timestamptz not null default now(),
  unique (question_id, answered_by)
);

-- how many open questions this person has (used to cap it at 5)
create function public.my_open_place_questions()
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.place_questions
  where asked_by = auth.uid() and expires_at > now();
$$;

-- may I answer this question? (my circle, still open, not my own)
create function public.can_answer_place_question(p_question uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.place_questions q
    where q.id = p_question and q.expires_at > now() and q.asked_by <> auth.uid()
      and public.is_member(q.circle_id)
  );
$$;

-- may I see this question's answers? (my circle)
create function public.in_place_question_circle(p_question uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.place_questions q
    where q.id = p_question and public.is_member(q.circle_id)
  );
$$;

alter table public.place_questions enable row level security;
alter table public.place_answers enable row level security;

create policy "Circle members see place questions" on public.place_questions
  for select to authenticated using (public.is_member(circle_id));
create policy "Members ask up to 5 open questions, open for at most 3 hours" on public.place_questions
  for insert to authenticated
  with check (
    asked_by = auth.uid() and public.is_member(circle_id)
    and expires_at <= now() + interval '3 hours 1 minute'
    and public.my_open_place_questions() < 5
  );
create policy "People remove their own questions" on public.place_questions
  for delete to authenticated using (asked_by = auth.uid());

create policy "Circle members see answers" on public.place_answers
  for select to authenticated using (public.in_place_question_circle(question_id));
create policy "Members answer open questions, once each" on public.place_answers
  for insert to authenticated
  with check (answered_by = auth.uid() and public.can_answer_place_question(question_id));
create policy "People remove their own answers" on public.place_answers
  for delete to authenticated using (answered_by = auth.uid());

grant select, insert, delete on public.place_questions, public.place_answers to authenticated;
grant execute on function public.my_open_place_questions() to authenticated;
grant execute on function public.can_answer_place_question(uuid) to authenticated;
grant execute on function public.in_place_question_circle(uuid) to authenticated;

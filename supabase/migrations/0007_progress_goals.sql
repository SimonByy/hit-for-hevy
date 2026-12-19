-- Progress en Goals. Alleen wat de grafieken nodig hebben: datum, titel, oefeningen en sets.
-- Alles hangt aan de gebruiker en verdwijnt mee bij "Disconnect and delete my data".
create table public.workouts (
  user_id uuid not null references public.users(id) on delete cascade,
  workout_id text not null,
  started_at timestamptz not null,
  title text not null default '',
  -- [{ "id": template, "title": naam, "sets": [["n", kg, reps], ...] }] met w/n/f/d = warm-up/normal/failure/drop
  exercises jsonb not null,
  primary key (user_id, workout_id)
);
create index workouts_user_started on public.workouts (user_id, started_at);

-- Stand van het ophalen uit Hevy. next_page null = volledig; daarna alleen wijzigingen sinds events_since.
create table public.workout_sync (
  user_id uuid primary key references public.users(id) on delete cascade,
  events_since timestamptz not null,
  next_page integer default 1,
  page_count integer,
  lock_until timestamptz,
  checked_at timestamptz
);

create table public.exercise_info (
  user_id uuid not null references public.users(id) on delete cascade,
  template_id text not null,
  type text not null,
  muscle text not null,
  primary key (user_id, template_id)
);

create table public.bodyweight (
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  weight_kg numeric(5,2) not null check (weight_kg between 20 and 500),
  primary key (user_id, date)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null check (kind in ('strength', 'bodyweight')),
  template_id text,
  -- naam van de oefening, voor als ze later uit Hevy verdwijnt
  title text not null default '',
  start_kg numeric(6,2) not null check (start_kg >= 0 and start_kg <= 1000),
  target_kg numeric(6,2) not null check (target_kg > 0 and target_kg <= 1000),
  created_at timestamptz not null default now(),
  check ((kind = 'strength') = (template_id is not null)),
  check (start_kg <> target_kg)
);
create index goals_user on public.goals (user_id, created_at);

alter table public.workouts enable row level security;
alter table public.workout_sync enable row level security;
alter table public.exercise_info enable row level security;
alter table public.bodyweight enable row level security;
alter table public.goals enable row level security;
revoke all on public.workouts, public.workout_sync, public.exercise_info, public.bodyweight, public.goals from anon, authenticated;

-- HIT for Hevy, fase 1. Toegepast op Supabase-project hit-for-hevy (eu-central-1) op 2026-12-17.
-- Geen Supabase Auth: identiteit = Hevy user_id, sessie via eigen ondertekende cookie.
-- Alle toegang server-side met de service role. RLS aan zonder policies + geen rechten voor
-- anon/authenticated: de publieke sleutel kan niets lezen of schrijven.

create table public.users (
  id uuid primary key default gen_random_uuid(),
  hevy_user_id text not null unique,
  hevy_username text,
  access_token_enc text not null,
  refresh_token_enc text not null,
  access_expires_at timestamptz not null,
  refresh_lock_until timestamptz,
  timezone text not null default 'Europe/Brussels',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.settings (
  user_id uuid primary key references public.users(id) on delete cascade,
  goal text check (goal in ('cut','maintain','bulk')),
  unit text not null default 'kg' check (unit in ('kg','lb')),
  rep_min smallint not null default 6 check (rep_min between 1 and 100),
  rep_max smallint not null default 10 check (rep_max between 1 and 100),
  weight_step_kg numeric(6,3) not null default 2.5 check (weight_step_kg > 0),
  folder_id bigint,
  folder_title text,
  onboarded_at timestamptz,
  updated_at timestamptz not null default now(),
  check (rep_min <= rep_max)
);

create table public.exercise_steps (
  user_id uuid not null references public.users(id) on delete cascade,
  exercise_template_id text not null,
  step_kg numeric(6,3) not null check (step_kg > 0),
  primary key (user_id, exercise_template_id)
);

-- weekday: ISO 1 = maandag ... 7 = zondag. Geen rij = rustdag.
create table public.weekly_schedule (
  user_id uuid not null references public.users(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  routine_id text not null,
  routine_title text not null,
  primary key (user_id, weekday)
);

alter table public.users enable row level security;
alter table public.settings enable row level security;
alter table public.exercise_steps enable row level security;
alter table public.weekly_schedule enable row level security;

revoke all on public.users, public.settings, public.exercise_steps, public.weekly_schedule from anon, authenticated;

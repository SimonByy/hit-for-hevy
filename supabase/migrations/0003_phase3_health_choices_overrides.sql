-- Fase 3: slaap en herstel, keuzes bij een slechte nacht, verschuivingen per datum.

-- Eén geheime token per gebruiker voor POST /api/health. Alleen de SHA-256-hash wordt bewaard.
create table public.health_tokens (
  user_id uuid primary key references public.users(id) on delete cascade,
  token_hash text not null unique,
  consented_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_received_at timestamptz,
  rate_window_start timestamptz,
  rate_count integer not null default 0
);

-- Alleen deze velden, maximaal 60 dagen. Zelfde datum + bron overschrijft.
create table public.health_samples (
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  source text not null check (char_length(source) between 1 and 40),
  sleep_minutes smallint check (sleep_minutes between 0 and 1440),
  hrv_ms numeric(6,1) check (hrv_ms > 0 and hrv_ms <= 500),
  resting_hr smallint check (resting_hr between 20 and 250),
  received_at timestamptz not null default now(),
  primary key (user_id, date, source)
);

-- Handmatige slaapkeuze (wint van metingen).
create table public.sleep_ratings (
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  rating text not null check (rating in ('poor','okay','good')),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

-- Keuze bij een heel slechte nacht, per dag.
create table public.day_choices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  choice text not null check (choice in ('match','move','skip','train')),
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

-- Verschuivingen per datum, los van het vaste weekschema. routine_id null = rustdag.
create table public.schedule_overrides (
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  routine_id text,
  routine_title text,
  choice_id uuid not null references public.day_choices(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, date, choice_id)
);
create index schedule_overrides_user_date_idx on public.schedule_overrides (user_id, date);

alter table public.health_tokens enable row level security;
alter table public.health_samples enable row level security;
alter table public.sleep_ratings enable row level security;
alter table public.day_choices enable row level security;
alter table public.schedule_overrides enable row level security;
revoke all on public.health_tokens, public.health_samples, public.sleep_ratings, public.day_choices, public.schedule_overrides from anon, authenticated;

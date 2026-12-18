-- Inloggen vanuit de beginscherm-app (iOS): Hevy-login opent in een apart Safari-venster met
-- eigen cookies. De state staat daarom server-side, en de app haalt de sessie op met een
-- eenmalig geheim dat alleen zij kent (alleen de SHA-256-hash wordt bewaard).
create table public.oauth_states (
  state_hash text primary key,
  handoff_hash text,
  created_at timestamptz not null default now(),
  used_at timestamptz
);

create table public.login_handoffs (
  handoff_hash text primary key,
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  used_at timestamptz
);

alter table public.oauth_states enable row level security;
alter table public.login_handoffs enable row level security;
revoke all on public.oauth_states, public.login_handoffs from anon, authenticated;

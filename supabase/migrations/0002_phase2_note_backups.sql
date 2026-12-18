-- Fase 2: back-up van de notities vóór elke "Add to Hevy", voor Undo en herstel.
create table public.note_backups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  routine_id text not null,
  local_date date not null,              -- dag in de tijdzone van de gebruiker (Undo kan dezelfde dag)
  -- [{ "index": 0, "exercise_template_id": "…", "pinned_notes": ["seat 4", "…"] }, …]
  notes_before jsonb not null,
  notes_after jsonb not null,
  status text not null default 'written' check (status in ('written','undone','failed')),
  created_at timestamptz not null default now(),
  undone_at timestamptz
);
create index note_backups_user_routine_idx on public.note_backups (user_id, routine_id, created_at desc);
alter table public.note_backups enable row level security;
revoke all on public.note_backups from anon, authenticated;

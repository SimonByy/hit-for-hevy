-- Eigen rep range per oefening (D33). Gaat voor op de rep range uit de routine in Hevy.
-- settings.goal (Cut, Maintain, Bulk) wordt sinds D33 niet meer gebruikt.
create table public.exercise_rep_ranges (
  user_id uuid not null references public.users(id) on delete cascade,
  exercise_template_id text not null,
  rep_min smallint not null check (rep_min between 1 and 100),
  rep_max smallint not null check (rep_max between 1 and 100),
  primary key (user_id, exercise_template_id),
  check (rep_min <= rep_max)
);
alter table public.exercise_rep_ranges enable row level security;
revoke all on public.exercise_rep_ranges from anon, authenticated;

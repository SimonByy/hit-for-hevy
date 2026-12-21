-- Vaste dagen naast de rotatie, toch trainen op een rustdag, eigen stijl voor notities, melding na de training (D30).

-- week: 7 stappen, maandag eerst, zelfde vorm als rotation. Leeg = nog nooit gebruikt.
alter table public.settings
  add column plan_mode text not null default 'rotation' check (plan_mode in ('rotation','week')),
  add column week jsonb not null default '[]'::jsonb
    check (jsonb_typeof(week) = 'array' and jsonb_array_length(week) in (0, 7)),
  -- {set} en {goal} worden ingevuld. note_styles_used: stijlen die HIT ooit in Hevy schreef, om de eigen regels te herkennen.
  add column note_style text not null default '{set}: 🎯 {goal}' check (char_length(note_style) <= 60),
  add column note_styles_used text[] not null default '{}',
  -- Melding na de training. workout_alert_id = laatste training waarvoor hij is afgehandeld.
  add column workout_alert boolean not null default false,
  add column workout_alert_id text,
  add column workout_checked_at timestamptz;

-- 'own' = zelf gekozen training op een rustdag; welke, staat in schedule_overrides.
alter table public.day_choices drop constraint day_choices_choice_check;
alter table public.day_choices add constraint day_choices_choice_check check (choice in ('match','move','skip','train','own'));

-- De wekker ook laten lopen voor wie alleen de melding na de training wil. Uit te voeren nadat de code online staat:
--   select cron.schedule('morning-reminders', '*/5 * * * *', $$
--     select net.http_post('https://hit-for-hevy.vercel.app/api/reminders/send', timeout_milliseconds := 30000)
--     where exists (select 1 from public.settings where reminder_time is not null or workout_alert)
--   $$);

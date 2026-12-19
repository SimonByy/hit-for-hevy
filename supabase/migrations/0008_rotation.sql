-- Plan: een rotatie (Upper, Lower, herhaal) in plaats van vaste weekdagen (D23).
-- Lijst van {"routineId": id of null (rustdag), "title": naam}, in volgorde.
alter table public.settings
  add column rotation jsonb not null default '[]'::jsonb
  check (jsonb_typeof(rotation) = 'array' and jsonb_array_length(rotation) <= 14);

-- Bestaande weekschema's omzetten. Elke dag training: de routines in volgorde, elk een keer.
-- Met rustdagen: de week zoals ze was, rustdagen inbegrepen.
update public.settings s
set rotation = case
  when (select count(*) from public.weekly_schedule w where w.user_id = s.user_id) = 7 then (
    select jsonb_agg(jsonb_build_object('routineId', r.routine_id, 'title', trim(r.routine_title)) order by r.first_day)
    from (
      select routine_id, min(routine_title) as routine_title, min(weekday) as first_day
      from public.weekly_schedule w where w.user_id = s.user_id group by routine_id
    ) r
  )
  else (
    select jsonb_agg(jsonb_build_object('routineId', w.routine_id, 'title', coalesce(trim(w.routine_title), '')) order by d.day)
    from generate_series(1, 7) as d(day)
    left join public.weekly_schedule w on w.user_id = s.user_id and w.weekday = d.day
  )
end
where exists (select 1 from public.weekly_schedule w where w.user_id = s.user_id);

-- weekly_schedule blijft staan als reserve; de app gebruikt ze niet meer.
-- schedule_overrides bewaart bij Skip welke training werd overgeslagen.

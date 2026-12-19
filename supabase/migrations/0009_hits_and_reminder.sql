-- Targets hit: de zelf aangepaste doelen die met Add to Hevy zijn meegestuurd (D26).
alter table public.note_backups
  add column edits jsonb not null default '[]'::jsonb check (jsonb_typeof(edits) = 'array');

-- Ochtendmelding: tijdstip in de tijdzone van de gebruiker, null = uit. reminder_sent_on = laatste dag waarop
-- de melding is afgehandeld (verstuurd, of niet nodig door een rustdag).
alter table public.settings
  add column reminder_time time,
  add column reminder_sent_on date;

-- Eén rij per toestel dat meldingen wil. Het adres en de sleutels komen van de browser.
create table public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  user_id uuid not null references public.users(id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- De wekker: elke 5 minuten, en alleen als iemand een melding wil. Het adres is openbaar en heeft geen geheim
-- nodig: het verstuurt alleen meldingen die op dat moment toch verstuurd moeten worden, elk hoogstens een keer.
-- Uit te voeren nadat /api/reminders/send online staat:
--   create extension if not exists pg_cron;
--   create extension if not exists pg_net with schema extensions;
--   select cron.schedule('morning-reminders', '*/5 * * * *', $$
--     select net.http_post('https://hit-for-hevy.vercel.app/api/reminders/send', timeout_milliseconds := 30000)
--     where exists (select 1 from public.settings where reminder_time is not null)
--   $$);

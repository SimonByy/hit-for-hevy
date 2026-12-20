-- Warm-ups kiest de gebruiker zelf, tenzij hij advies aanzet in Settings (D29).
alter table public.settings add column advise_warmups boolean not null default false;

-- Muscles (D36): de helpende spieren van een oefening, zoals Hevy ze opgeeft.
-- null = nog niet opgehaald; de volgende synchronisatie vult dat aan. Leeg = de oefening heeft er geen.
alter table public.exercise_info add column secondary_muscles text[];

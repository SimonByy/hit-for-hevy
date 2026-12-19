-- Aparte sleutel voor de iPhone-Opdracht. HIT maakt bij elke start een nieuwe en geeft die mee,
-- zodat de Opdracht niets op de iPhone hoeft te bewaren. Alleen de SHA-256-hash staat hier.
-- token_hash blijft de sleutel voor andere apps (webhook).
alter table public.health_tokens add column shortcut_token_hash text unique;

-- Wie al gekoppeld was, gebruikte de Opdracht: hun bestaande sleutel blijft werken.
update public.health_tokens set shortcut_token_hash = token_hash;

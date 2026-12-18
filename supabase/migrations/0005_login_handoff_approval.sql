-- De overdracht naar de beginscherm-app vraagt een bewuste bevestiging in het Safari-venster
-- waar je inlogde. Zonder die bevestiging kan niemand de sessie ophalen (bescherming tegen een
-- doorgestuurde loginlink).
alter table public.login_handoffs add column approved_at timestamptz;

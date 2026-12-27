# Issues en open vragen

## Open (stap 0)

- **I0. Proef 1 (2026-12-17): koppelen werkt, routinemappen lezen niet.** Token ontvangen (`expires_in` 3600, refresh token aanwezig). `GET /v1/routine_folders` gaf `403 Forbidden access to scope 'read-routine'`. Oorzaak: de app was aangemaakt met `modify-workout` in plaats van `modify-routine`. De docs kloppen dus. Scopes zijn achteraf niet te wijzigen in het dashboard → nieuwe app met `read-workout`, `modify-routine`, `read-exercise`.
- **I1. Setvolgorde in exercise history.** `GET /v1/exercise_history/{id}` heeft geen set-`index`. Proef toont of de volgorde per workout klopt. Zo niet: historiek via `GET /v1/workouts/{id}` (heeft `index`), wat meer requests kost (pageSize max 10).
- **I2. Redirect naar localhost.** Onbekend of een Hevy OAuth-app `http://localhost` als redirect-URI accepteert. Zo niet: proef pas na eerste Vercel-deploy.
- **I3. Antwoord van `POST /v1/routines`.** Spec zegt `{ routine: Routine }`; proef controleert dit.
- **I4. Levensduur refresh token** staat niet in de docs. Behandelen als "kan verlopen" → opnieuw koppelen.
- **I5. Gratis Hevy-accounts: max 4 routines.** Het tweede testaccount kan misschien geen testroutine aanmaken; dan een bestaande routine van dat account gebruiken (alleen een eigen testaccount).
- **I6. Rate limit PUT 20/5 min per account.** Gedeeld met andere apps van de gebruiker. 429 heeft geen Retry-After.
- **I7. Goedkeuring.** Na 10 accounts is Hevy-review nodig. Voor de jury: tijdig het Labs-intakeformulier indienen (deadline 16 januari 2027).

## Ideeën voor later (niet bouwen)

- Hevy app-webhook `workout.created` (bestaat, geen Pro nodig) om de melding na de training meteen te sturen in plaats van binnen 5 minuten.
- Native app, Garmin/Oura/WHOOP/Polar, AI-chat, betalingen.

## Gevonden tijdens de proef

- **I8. `PUT /v1/routines` weigert `rep_range: null`** (400 "Expected object, received null"), hoewel de spec het nullable noemt en `GET`/`POST` het wel geven/aanvaarden. Oplossing: `rep_range` weglaten als het null is. Bevestigd in proef 3: structuur na PUT identiek, sets zonder rep range blijven zonder.
- **I9. `POST /v1/routines` behoudt de structuur**: een kopie van "Upper" (12 oefeningen) was identiek aan de bron (behalve titel).
- **I10. Exercise history-volgorde (I1, deels opgelost):** nieuwste workout eerst; binnen een workout warm-up vóór werkset. Volgorde van meerdere sets van hetzelfde type nog niet bewezen → in fase 2 één keer vergelijken met `GET /v1/workouts/{id}` (heeft `index`).
- **I11. Vandaag al gelogd** telt mee als "vorige sessie": Today toont dan de targets voor de volgende keer. Fase 3 verbergt de Rough-night-keuzes in dat geval.
- **I12. Laag (review fase 2, niet opgelost):** stepper ververst targets bij elke wijziging (extra Hevy-calls); twee snelle tikken kunnen in theorie twee back-ups maken (knop is wel disabled); targets worden bij Add opnieuw berekend (kan afwijken als je tussendoor traint); melding bij mislukt herstel na 429 is algemeen.

- **I13. `settings.goal` is ongebruikt** sinds D33. De kolom mag weg bij een volgende opruiming.
- **I14. Statusbalk op iPhone (D33).** Opgelost op basis van bronnen en metingen in Chromium, nog te bevestigen op een echt toestel. Na het wisselen van stijl of thema kan iOS de oude kleur houden tot de app opnieuw opent.
- **I15. Android: terugknop, badge en tekst (D35).** Opgelost en getest in Chromium met een nagebootste Pixel 7. Nog te bevestigen op een echt toestel: de terugknop en veeg terug in de geïnstalleerde app, en hoe de badge in de statusbalk staat.
- **I16. Terugknop: kleine grenzen.** Browsers zonder Navigation API houden het oude gedrag. Na herladen met een sheet open kost teruggaan één extra stap.
- **I17. Classic donker: vlakken in een sheet vallen weg.** `.sheet-surface` zet `--color-group`, maar door `@theme inline` gebruikt `bg-group` rechtstreeks `--group`. Bestond al voor Muscles, geldt voor elke sheet.

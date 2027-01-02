# Beslissingen

Bron: developers.hevy.com (Overview, Authentication, Rate limits, API reference via `/openapi.json` v0.0.1, Developer terms, Hevy Labs), gelezen op 2026-12-17.

## D1. Koppelen: OAuth 2.0 authorization code (zonder PKCE)

- Authorize: `https://hevy.com/oauth/authorize?client_id=…&redirect_uri=…&state=…`
  - `redirect_uri` moet exact overeenkomen met een redirect-URI van de app.
  - `state`: willekeurige string, controleren bij terugkeer. Weigeren geeft `error=access_denied`.
  - **Geen `scope`-parameter**: scopes worden vastgelegd bij het aanmaken van de OAuth-app.
  - **PKCE wordt niet vermeld** → niet gebruiken (ook niet "voor de zekerheid" meesturen; onbekende parameters zijn gokwerk).
- Code: één keer bruikbaar, verloopt na 10 minuten.
- Token: `POST https://hevy.com/api/token` (form-encoded), `grant_type=authorization_code`, `code`, `client_id`, `client_secret`. Alleen server-side.
  - Antwoord: `access_token`, `token_type: "Bearer"`, `expires_in: 3600`, `refresh_token`, `user_id`, `username`, `profile_pic`.
  - `user_id` bewaren (identificeert de gebruiker; ook in webhooks).
- API-calls: `Authorization: Bearer <access_token>` naar `https://api.hevyapp.com`.

## D2. Levensduur tokens

- Access token: 1 uur.
- Refresh token: **éénmalig** (rotatie). Nieuwe refresh token eerst opslaan, dan pas de nieuwe access token gebruiken. Nooit parallel refreshen → server-side lock per gebruiker (bv. `SELECT … FOR UPDATE` in Supabase of een `refreshing_until`-kolom).
- Levensduur van de refresh token zelf staat **niet** in de docs → behandelen als "kan ooit ongeldig worden": bij fout → gebruiker opnieuw laten koppelen.
- Intrekken kan door de gebruiker in Hevy onder "Apps and AI plugins"; dan faalt elke call → status "Disconnected" tonen.

## D3. Scopes

Gevraagd: `read-workout`, `modify-routine`, `read-exercise`. Ze bestaan alle drie.

| Scope | Nodig voor |
|---|---|
| `read-workout` | `GET /v1/workouts`, `/v1/workouts/{id}`, `/v1/workouts/events`, `/v1/exercise_history/{templateId}` |
| `modify-routine` | `GET/PUT /v1/routines…`, `GET /v1/routine_folders` (bevat read-routine) |
| `read-exercise` | `GET /v1/exercise_templates/{id}` → type oefening (gewicht+reps / lichaamsgewicht / tijd / afstand) |

Geen `read-profile`: `username` komt al mee bij de token-uitwisseling. kg/lb kiest de gebruiker in Settings.

## D4. Hevy Pro

- **De ontwikkelaar (Simon) heeft Hevy Pro nodig** om een OAuth-app aan te maken (Terms §4).
- **Gebruikers hebben géén Pro nodig** voor een goedgekeurde integratie.
- Vóór goedkeuring: werkt voor **10 Hevy-accounts**. Daarna review (via Hevy Labs-intakeformulier).
- De persoonlijke `api-key` vereist Pro en is enkel voor eigen data → niet gebruiken in de app.

## D5. Rate limits

- Alle requests: 1.000 per 5 min **per IP** (Vercel-server deelt dit over alle gebruikers).
- `PUT /v1/routines/{id}`: **20 per 5 min per account** (gedeeld met andere apps van die gebruiker).
- Vast venster vanaf eerste request. Overschrijding: HTTP 429, lege body, **geen Retry-After**.
- Gevolg: één "Add to Hevy" = 1 PUT (+ GET's). Undo = 1 PUT. Bij 429 op de server: niet herhalen.
- Aangepast op 2027-01-02, in opdracht van Simon: bij 429 op "Add to Hevy" wacht Today zelf 5 minuten (het hele venster), met aftellen en **Cancel**, en probeert het dan één keer opnieuw. Faalt dat ook, dan staat er "Hevy is busy. Try again in a few minutes." Alleen zolang Today open is. Wie tijdens het wachten een target wijzigt, tikt zelf opnieuw. Was de telefoon langer dan een uur na het wachten vergrendeld, dan schrijft HIT niets meer vanzelf. Undo toont alleen de melding. Code: `lib/hevy-wait.ts`.
- Paginatie: `pageSize` max **10** voor workouts, routines, folders, events.

## D6. Settypes

`warmup`, `normal`, `failure`, `dropset` (exacte strings, ook in exercise history als `set_type`).

## D7. Een routine bijwerken

- `PUT /v1/routines/{routineId}` met body `{ "routine": { title, folder_id, notes, exercises: [...] } }`.
- **Volledige vervanging**: er is geen partiële update. Alles moet mee terug: `title`, `folder_id` (null = "My Routines" → dus altijd de bestaande waarde meesturen), routine-`notes`, en per oefening `exercise_template_id`, `superset_id`, `rest_seconds`, `pinned_notes`, `sets[]` met `type`, `weight_kg`, `reps`, `distance_meters`, `duration_seconds`, `custom_metric`, `rep_range {start,end}`.
- `index`-velden zitten niet in de PUT; volgorde = volgorde in de array.
- Antwoord 200 bevat de bijgewerkte routine; 404 als de routine niet van de gebruiker is.

## D8. Waar de notitie komt (afwijking van de opdracht: verduidelijking)

- Per oefening bestaan **`pinned_notes`** (array van `{content}`, max 10.000 tekens per notitie). Het oude veld `notes` per oefening is **deprecated** en wordt genegeerd als `pinned_notes` wordt meegestuurd.
- `pinned_notes` in de PUT **vervangt alle notities van die oefening**. Hun ID's veranderen bij elke update → nooit op ID vertrouwen, alleen op inhoud.
- Beslissing: de targets van één oefening = **één eigen pinned note** met de regels `… | 🎯 …`, achteraan in de lijst. Notities van de gebruiker blijven ongewijzigd en in dezelfde volgorde ervoor ("blijft boven de targets").
- Staat er een gemengde notitie (gebruiker typte in Hevy iets in onze notitie), dan worden alleen de regels met `| 🎯` vervangen en blijft de rest op zijn plaats.
- De routine-brede `notes` wordt niet aangeraakt.

## D9. Historiek lezen

- `GET /v1/exercise_history/{templateId}` geeft losse sets met `workout_id`, `workout_start_time`, `set_type`, `weight_kg`, `reps`… maar **geen set-`index`**. De volgorde binnen een workout is niet gedocumenteerd.
- Daarom: setvolgorde baseren op `GET /v1/workouts/{id}` of `GET /v1/workouts` (sets hebben `index`). Exercise history enkel als snelle index. → verifiëren in de proef (zie issues).
- Lichaamsgewicht/tijd/afstand: bepalen via `GET /v1/exercise_templates/{id}` (`type`).

## D10. Developer Terms die het ontwerp sturen

- Geen Hevy-logo in ons logo, niet suggereren dat Hevy de app maakt of steunt. "HIT for Hevy" mag als we het duidelijk als **onafhankelijke companion** voorstellen → disclaimer in Settings en onboarding: "Not made by or affiliated with Hevy."
- Toestemmingsscherm vóór koppelen: wie we zijn, doel, scopes, ontvangers.
- Bewaar Hevy-data niet langer dan nodig; bij disconnect alles uit actieve systemen wissen. → wij slaan geen workouts op, alleen tokens, instellingen en notitie-back-ups.
- Geen statistieken over gebruikers heen; geen AI-training.
- Secrets nooit in clientcode, repo of logs.
- Slaap/HRV/rusthartslag zijn gezondheidsgegevens (AVG art. 9) → expliciete, aparte toestemming met intrekking.
- Webhooks bestaan (`workout.created`, zonder Pro), maar staan op de "niet bouwen"-lijst.

## D11. Hevy Labs

Inzendingen open tot **16 januari 2027**. Nodig: live link, repo, 3 screenshots. Jury gebruikt eigen accounts → binnen de limiet van 10 accounts blijven of goedkeuring aanvragen.

## D12. Infrastructuur (fase 1)

- **Supabase-project `hit-for-hevy`** (eu-central-1), apart van Health Hub. Health Hub is op Simons vraag gepauzeerd (gratis limiet: 2 actieve projecten). Hervatten kan in het Supabase-dashboard.
- **Geen Supabase Auth.** Identiteit = Hevy `user_id`. Sessie = eigen httpOnly-cookie, HMAC-ondertekend met `SESSION_SECRET`, `SameSite=Lax`, `Secure`.
- **Alle databasetoegang server-side met de service role.** RLS aan op elke tabel, **zonder policies**, en `revoke all` voor `anon`/`authenticated`. Supabase-advisor meldt "RLS enabled, no policy" (INFO): bewust zo.
- **Tokens versleuteld** met AES-256-GCM (`TOKEN_ENCRYPTION_KEY`, 32 bytes), formaat `v1.<iv>.<tag>.<ciphertext>` in base64url. Sleutel alleen in env vars.
- **OAuth `state`**: random 32 bytes in een kortlevende httpOnly-cookie (10 min), vergeleken met timing-safe compare. Geen PKCE (D1).
- **Refresh-lock**: `refresh_lock_until` voorkomt dubbel refreshen (refresh tokens zijn éénmalig, D2).
- **Disconnect and delete my data**: verwijdert de `users`-rij (cascade naar alle tabellen) en de sessiecookie. Hevy heeft geen revoke-endpoint in de docs → de app zegt erbij hoe je ook in Hevy de koppeling verbreekt ("Apps and AI plugins").
- Migraties staan in `supabase/migrations/`.

## D13. Regels: interpretaties (fase 2)

Waar de opdracht ruimte liet, gekozen zo dat élk voorbeeld uit de testtabel klopt:

- **Sessie** = een workout waarin de oefening voorkomt (exercise history, gegroepeerd op `workout_id`). Sets vergelijken op settype + volgorde binnen dat type (2e `normal` set ↔ 2e `normal` set). Volgorde binnen een workout = volgorde in exercise history: geverifieerd tegen `GET /v1/workouts` (index) op 2026-12-17 (I1/I10 opgelost).
- **Basis**: vorige sessie. Zijn er ≥ 3 sessies op hetzelfde gewicht als de vorige (laatste 3 daarvan, vorige inbegrepen) en ligt de vorige ≥ 2 reps onder hun gemiddelde, dan basis = afgerond gemiddelde (half naar boven).
- **Stilstand (regel 3)**: de laatste 3 sessies op hetzelfde gewicht (slechte nachten niet meegeteld) en geen van de latere twee heeft méér reps dan de eerste van die drie. 8,8,8 = stilstand; 7,8,4 = niet (8 > 7); 6,7,8 = niet.
- **Bovenkant gehaald (regel 2)**: basis-reps ≥ bovenkant van de rep range.
- **Afronden op gewichtsstap**: naar het dichtstbijzijnde veelvoud, half naar boven (43 → 42.5 bij 2.5).
- **Drop set**: gewicht = 75 % van het doelgewicht van de set ervoor (afgerond op stap), reps = basis-reps van de drop set + 1. Bij "Match last time"/2 slechte nachten: doel = basis.
- **Lichaamsgewicht** (geen gewicht in historiek): alleen reps; regel 2 kan geen gewicht toevoegen → valt door naar +1 rep (of basis bij stilstand/slechte nachten). Tijd/afstand/cardio en "assisted": overslaan (geen doel, geen regel).
- **Linkerkant** van de notitie en "vorige keer" op Today = de basis.
- **Labels**: `Warm-up` (meerdere: `Warm-up 1`, `Warm-up 2`), `Set N` (N = volgnummer onder normale sets), `Failure` / `Failure N`, `Drop` / `Drop N`.
- **Getallen**: kg zonder overbodige nul (86, 42.5). In lb-modus tonen we lb, afgerond op de stap in lb. Lichaamsgewicht: `Set 1: 12 reps | 🎯 13 reps`.

## D14. Slaap, herstel en schema (fase 3)

- **Een nacht** hoort bij de datum waarop je wakker wordt (`date` in `/api/health`).
- **Slechte nacht**: handmatige keuze wint (Poor = slecht, Okay/Good = niet slecht). Anders slecht als `sleep_minutes < 360`, of als HRV laag én rusthartslag hoog; is er maar één van die twee bruikbaar, dan telt die alleen. Geen data = niet slecht.
- **Laag/hoog**: meer dan 1 standaardafwijking (populatie-SD) onder/boven het gemiddelde van de 28 dagen vóór die nacht, alleen metingen van **dezelfde bron**, en pas vanaf **14** metingen. Anders telt die waarde niet. Geen vergelijking tussen gebruikers of bronnen. Geen medische uitspraken in de app.
- **Heel slechte nacht** (toont "Rough night"): alleen op een trainingsdag die nog niet gelogd is in Hevy, en: handmatig Poor, of `sleep_minutes < 300`, of ≥ 2 slechte nachten na elkaar (eindigend vandaag).
- **Slaap zonder dubbeltelling**: de Opdracht stuurt naast (of in plaats van) `sleep_minutes` ook `sleep_segments: [{start,end}]` (ISO 8601) van alleen echte slaapfases (Core/Deep/REM/Asleep); de server neemt de unie van de intervallen, zodat overlappende bronnen niet dubbel tellen. Opgeslagen wordt alleen `sleep_minutes`. Uitbreiding van het formaat uit de opdracht, achterwaarts compatibel.
- **Schema**: het vaste weekschema verandert nooit. Verschuivingen staan per datum in `schedule_overrides`. `Move`: morgen rust → naar morgen; anders schuift alles tot de eerstvolgende rustdag (binnen 7 dagen) één dag op en die rustdag vangt het op; geen rustdag → niet aangeboden ("No rest day this week to move into."). `Skip`: vandaag wordt rust, de rest blijft. Alles in de tijdzone van de gebruiker, op datums (dus over een weekgrens heen). Elke keuze is dezelfde dag terug te draaien (overrides van die keuze worden gewist).
- **Opdracht delen**: een .shortcut-bestand moet door Apple ondertekend zijn; dat kan alleen op een iPhone/Mac. Simon bouwt hem één keer volgens `docs/shortcut.md` en deelt hem als iCloud-link; die link staat in env `NEXT_PUBLIC_SHORTCUT_URL` en de app toont een knop "Install Shortcut". De token wordt via een importvraag gevraagd.

## D15. Kant-en-klare Opdracht (2026-12-17)

- Simon liet Apple Intelligence de Opdracht bouwen en exporteerde `HIT Health.shortcut`. Het bestand is door Apple ondertekend (AEA, profiel 0: alleen handtekening, geen versleuteling); de inhoud is uitgepakt en actie per actie gecontroleerd.
- Klopt: 28 acties, alle variabelen verwijzen naar de juiste stap (token, HRV −12 u, rusthartslag −1 dag, slaapblokken, datum `yyyy-MM-dd`, POST met `Authorization: Bearer` + JSON-velden als tekst). Geen echte token in het bestand (`PASTE_YOUR_TOKEN`), geen importvraag.
- Afwijking 1: de slaaptekst is `{{"start":…}}` (dubbele accolades), geen geldige JSON. Server vangt dit op (`parseSegmentsText`), want een ondertekend bestand kan niet aangepast worden zonder opnieuw te exporteren.
- Afwijking 2: slaapfilter is "Any" met "Begindatum is vandaag" of "Einddatum is vandaag". Werkt: alle slaap die vandaag eindigt of begint (een dutje later vandaag telt mee als de Opdracht 's middags draait; 's ochtends geen probleem).
- Gehost als `public/HIT-Health.shortcut`; knop "Install Shortcut" in Apple Health en op de uitlegpagina, met de instructie om in de eerste Tekst-actie `PASTE_YOUR_TOKEN` te vervangen.

## D16. Login in de beginscherm-app en één-knop-installatie (2026-12-17)

- iOS geeft een web-app op het beginscherm een eigen cookie-opslag; de Hevy-login opent in een apart Safari-venster. Daarom: server-side OAuth-state (`oauth_states`), een eenmalig geheim in de app (alleen de hash naar de server) en `login_handoffs`. De app haalt de sessie pas op na een **bewuste tik "Sign in the HIT app"** in het Safari-venster (bescherming tegen een doorgestuurde loginlink), binnen 10 minuten, één keer. Sessie 180 dagen.
- De uitlegpagina, prompt en tekening zijn uit de app (op Simons vraag); `docs/shortcut.md` en `scripts/shortcut-preview.mjs` blijven als referentie.
- De token automatisch in de Opdracht zetten kan niet: het bestand is door Apple ondertekend en elke wijziging breekt de handtekening; ondertekenen kan alleen op een iPhone/Mac. Tokens beginnen nu met `hit_`, zodat een volgende versie van de Opdracht de token zelf van het klembord kan halen (zie progress).
- **Token via de app i.p.v. klembord** (Simons voorkeur): de app opent `shortcuts://run-shortcut?name=HIT%20Health&input=text&text=<token>`. Die link blijft op de telefoon (app → Opdrachten), gaat niet over het netwerk, dus geen token in een HTTP-URL. De Opdracht bewaart de token bij de eerste run in een bestand. Staat achter `NEXT_PUBLIC_SHORTCUT_TAKES_INPUT=1` tot het nieuwe ondertekende bestand er is.

## D17. Opdracht v2: zelfstandig, één keer per dag (2026-12-17)

Gecontroleerd (57 acties, uitgepakt uit het ondertekende bestand):
- Token uit de invoer van de Opdracht (`hit_…`) → `hit_token.txt`; anders uit dat bestand; zonder geldige token stopt hij. Header gebruikt de juiste variabele.
- Stuurt maar één keer per dag (`hit_sent.txt` met de datum) en pas als de laatste slaap ≥ 30 min geleden eindigde. Alle JSON-velden verwijzen naar de juiste stap.
- Server-aanpassing: de Opdracht markeert een dag als verstuurd als het antwoord "ok" bevat. Foutantwoorden van `/api/health` mogen dat woord dus nooit bevatten ("invalid_token" → "unauthorized"); Playwright-test bewaakt dit.
- **Nog fout in het bestand:** slaapfilter = "Begindatum is vandaag" **én** "Einddatum is vandaag" (Alle). Slaap die vóór middernacht begon valt weg → te weinig slaap, mogelijk valse "slechte nacht". Simon verwijdert "Begindatum is vandaag" en exporteert opnieuw.
- Dubbele accolades in de slaaptekst blijven; de server vangt dat op.
- Gehost als `public/HIT Health.shortcut` (bestandsnaam = naam van de Opdracht, nodig voor `shortcuts://run-shortcut?name=HIT%20Health`). `NEXT_PUBLIC_SHORTCUT_TAKES_INPUT=1` in Vercel.

## D18. Definitieve Opdracht via iCloud-link (2026-12-18)

- De doorgestuurde `.shortcut`-bestanden waren telkens een oude kopie; daarom gedeeld als iCloud-link `https://www.icloud.com/shortcuts/6a19a106488041e9bedbfcf47905782f`. De inhoud is via Apples record-API (`/shortcuts/api/records/<id>` → `shortcut` plist) opgehaald en actie per actie gecontroleerd (57 acties).
- Klopt: naam "HIT Health"; neemt Tekst als invoer; token uit invoer (`hit_…`) → `hit_token.txt`, anders uit dat bestand, zonder geldige token stoppen; één keer per dag (`hit_sent.txt`); slaap = Type Slaap, Einddatum vandaag, Begindatum op of vóór nu (slaap vóór middernacht telt mee); pas versturen als de laatste slaap ≥ 30 min geleden eindigde; ISO 8601 met tijd; HRV laatste 12 u gemiddeld; rusthartslag laatste 24 u nieuwste; POST met `Authorization: Bearer` + 5 JSON-velden; succes alleen bij `"ok":true`.
- Dubbele accolades in de slaaptekst: de server vangt dit op (`parseSegmentsText`).
- `NEXT_PUBLIC_SHORTCUT_URL` = die iCloud-link; het zelf gehoste bestand is verwijderd (het was een oude versie).

## D19. Geen automatisering nodig (2026-12-18)

- Apple laat geen app of website een Opdrachten-automatisering aanmaken of meesturen, en er is geen trigger "nieuwe slaapdata". Daarom start HIT de Opdracht zelf: opent Today en ontbreekt de slaap van vannacht, dan opent de app `shortcuts://run-shortcut?name=HIT%20Health` (max. 1× per 30 min, alleen als "Connect the Shortcut" ooit getikt is). Terug in HIT ververst Today. Buiten de beginscherm-app met `x-success` terug naar `/today`; in de beginscherm-app zonder (iOS zou de link in Safari openen).
- Gevolg: geen enkele instelling voor de gebruiker. De data komt binnen op het moment dat ze nodig is (bij het openen van Today). Nadeel: kort wisselen naar Opdrachten de eerste keer per ochtend.

## D20. De Opdracht bewaart niets meer op de iPhone (2026-12-19)

- Bij de tweede gebruiker stopte de Opdracht met "Locatie bestaat niet": het bewaren van `hit_token.txt` (stap 3) mislukte, dus er kwam nooit een verzoek op de server. De oorzaak op dat toestel is niet vastgesteld (mogelijk iCloud Drive uit).
- HIT haalt nu bij elke start een verse sleutel (`POST /api/health/shortcut-key`) en geeft die als invoer mee. De vorige Opdracht-sleutel vervalt dan. Kolom `shortcut_token_hash`; `token_hash` blijft de sleutel voor andere apps (webhook) en wordt niet door een sync vervangen.
- De sync-knop en automatische start verschijnen alleen bij wie de Opdracht gebruikt (`shortcut_token_hash` gevuld), niet bij gebruikers van een andere app.
- `hit_sent.txt` is ook niet nodig: HIT start alleen zelf als de slaap van vannacht ontbreekt, max. 1x per 30 min, en de server voegt dubbele metingen samen.
- Vervangt het bewaren van token en datum uit D16, D17 en D18.

## D21. iPhone of Android kiezen, en Life Dashboard echt nagekeken (2026-12-19)

- Stap 4 van de onboarding en Settings vragen nu iPhone of Android, elk met een eigen volledige uitleg. iPhone = de Opdracht; Android = de app Life Dashboard (Health Connect). Op iPhone staat Life Dashboard onderaan als andere manier.
- Nagekeken tegen hun eigen bronnen: broncode Android (8848e7d) en iPhone (2b0cf00), payload-referentie, en de officiele testvoorbeelden van het Life Dashboard Protocol (c9f6e35). Geen geldige Health-zending van de apps wordt nog geweigerd; 369 kapotte voorbeelden geven geen crash.
- Daardoor gevonden en opgelost: de eerste sync bevat 7 dagen (we namen de langste nacht, nu de laatste); latere syncs bevatten alleen wat nieuw is (zonder slaap gaven we 400, dat blijft een week in hun wachtrij; nu 200 en genegeerd, een losse rusthartslag wordt bewaard); een dutje vervangt de nacht niet; "in bed" telt niet als de nacht; limiet van 256 KB naar 4 MB.
- **Niet getest op een echt Android-toestel of met de betaalde iPhone-app.** De knopnamen in de uitleg komen uit hun handleiding van december 2026.
- Toestemming: een sleutel wordt pas gemaakt als de gebruiker op Connect of Create my key tikt, onder de uitleg wat er bewaard wordt.
- HealthArrival toont in de uitleg zelf of er data is aangekomen.

## D22. Progress en Goals (2026-12-19)

- **Oude app `progress-dashboard`** (Vercel, broncode uit de deploy gelezen): data in een KV-opslag voor een gebruiker, grafieken met Recharts en kleurverloop. Overgenomen: Epley tot 12 reps, warm-ups niet meetellen, de lopende week niet in de trend. Niet overgenomen: opslag en grafieken (ontwerpregels, gewicht van de bibliotheek).
- **Trainingen worden nu wel bewaard** (wijzigt D10): zonder kopie kost elke grafiek tientallen Hevy-verzoeken. Alleen datum, titel, oefening, settype, gewicht en reps; geen notities, foto's of RPE. Eerst alles per 8 pagina's, daarna alleen `/v1/workouts/events`. Verdwijnt mee bij "Disconnect and delete my data" (cascade).
- **Filteren gebeurt in de browser**: een keer laden, daarna geen verzoeken meer. Filters blijven bewaard in localStorage.
- **Overall strength** = gemiddelde verandering in est. 1RM van de 6 meest getrainde lifts, per week aan elkaar geketend. Een som in kg zou springen als een oefening begint of stopt. Een lift telt niet meer na 6 weken zonder training.
- **PR** = nieuw record aller tijden in est. 1RM of zwaarste set; de eerste keer telt niet.
- **Spiergroep** = de hoofdspiergroep van Hevy, samengevoegd tot Chest, Back, Shoulders, Arms, Legs, Core, Other.
- **Goal**: huidig = beste est. 1RM ooit (of laatste lichaamsgewicht). Start wordt ingevuld met de huidige waarde en is aanpasbaar.
- **Lichaamsgewicht** wordt in HIT zelf gelogd; voor Hevy's `body_measurements` heeft de app geen scope.
- "Geen grafieken" uit de oorspronkelijke opdracht vervalt op vraag van Simon.

## D23. Rotatie in plaats van weekdagen (2026-12-19)

- **Plan = een volgorde die zich herhaalt** (`settings.rotation`, max. 14 stappen, rustdag = null). Vervangt het weekschema uit D14; `weekly_schedule` blijft als reserve staan maar wordt niet meer gelezen.
- **Wat volgt, komt uit Hevy en wordt nergens bijgehouden**: zoek de laatst gelogde training in de rotatie en neem de volgende. Herkend op routine, anders op naam. Trainingen buiten de rotatie (lopen) tellen niet mee. Staat een training er twee keer in, dan beslist wat ervoor kwam.
- **Gemiste dag of extra training**: alles schuift mee. Rustdagen tellen vanaf de laatste training, alleen als ze in de rotatie staan.
- **Move** houdt vandaag vrij, de rest schuift een dag. **Skip** bewaart in `schedule_overrides` welke training werd overgeslagen en gaat door met de volgende.
- **Kan Hevy niet gevraagd worden**, dan toont HIT geen voorspelling: zonder de laatste training is dat een gok.
- **Omzetting**: elke dag training = de routines in volgorde; een week met rustdagen blijft als zevendaagse rotatie.
- **Progress**: metric is een keuze en geen filter (geen chip, blijft bij Reset). Weekdetail staat alleen in "Your main lifts": beste set en verschil in est. 1RM met de week ervoor.

## D24. Nieuwe look, gekozen door Simon (2026-12-19)

- Keuze uit uitgetekende opties: antraciet als donkere achtergrond, blauw als hoofdkleur, Progress met een groot getal, gevulde lijn en drie tegels, vier tabs met gekleurde chips, main lifts met mini-grafiek, kracht per spiergroep als tegels, Plan met folder, rotatie en vandaag onderaan.
- **Geen rij met actieve filters en geen Reset meer**: een filter verander je waar je hem kiest.
- **Het grote getal volgt het aangetikte punt** (week of dag); een tweede tik gaat terug.
- **Kracht per spiergroep** = dezelfde berekening als Overall, met de 6 meest getrainde lifts van die groep. Main lifts tonen de beste score per week, zodat lijst en groot getal hetzelfde zeggen.
- **Kleur per spiergroep** staat altijd naast de naam: de zes kleuren zijn voor kleurenblinden niet allemaal te onderscheiden en staan daarom nooit samen zonder naam.
- Tekst op de hoofdkleur is donker in donkere modus (`--on-accent`); wit op dit blauw leest te slecht.
- Boven 20 punten is de lijn recht in plaats van gebogen.

## D25. Strength voorop, 1 week, pop-up per lift (2026-12-19)

- Keuzes van Simon: alle werksets onder elkaar in Plan, alleen de naam bij main lifts, korte pop-up bij een tik, Strength als groei in procent, periode bij de spiergroepen, "How do you feel?" uitklapbaar.
- **Strength** = groei van de beste set per week. Rekent met est. 1RM (anders gewicht, anders reps), maar toont de set zelf. De est. 1RM is de laatste keuze.
- **1W** = de laatste 7 dagen tegenover de 7 dagen ervoor, of de vorige keer als een lift toen niet getraind is (max. 42 dagen). Volume en reps per dag. Zonder vorige keer tonen we geen groei.
- De pop-up heeft een eigen periode, zodat de pagina erachter niet verandert.
- **Databasevragen altijd vers** (`lib/db.ts`): React onthoudt gelijke GET-vragen binnen een pagina. Wie op een nieuwe Hevy-sleutel wachtte, zag daardoor steeds de oude, en Plan of Today gaf elk uur kans op "Could not load". Nagespeeld met een verlopen sleutel: eerst 32 s en mislukt, nu onder 2 s.
- **Periodes** (keuze van Simon uit vijf mock-ups): een balk onder de tabs die blijft staan bij het scrollen, want ze geldt voor alles op de pagina.

## D26. Targets hit, Goals op tempo, ochtendmelding (2026-12-20)

- **Targets hit** (mock-up B, keuze van Simon): na de training een kaart met "5 of 7 targets hit" en meteen alle werksets, het teken van de app naast elke gehaalde set, een lege ring als het net niet lukte. Volgende training en volgende targets staan onderaan.
- **De targets van vanochtend worden opnieuw berekend** uit de geschiedenis van voor de training, met dezelfde keuze. Alleen eigen aanpassingen worden bewaard (`note_backups.edits`). Zo werkt het ook zonder "Add to Hevy".
- **Gehaald** = minstens het gewicht en minstens de reps. Meer gewicht dan het doel telt altijd, ook met minder reps (vraag van Simon na zijn eerste training ermee). Sets worden op volgorde vergeleken; warm-ups en niet gedane sets tellen niet.
- **Plateau-regel weg** (vraag van Simon): het doel is altijd de volgende stap. Het trainingsdoel (Cut, Maintain, Bulk) verandert daardoor niets meer aan de targets.
- **Tempo bij Goals**: rechte lijn door de laatste 12 weken. Kracht minstens 4 weken met gegevens over 21 dagen, lichaamsgewicht minstens 3 over 14 dagen, laatste punt hoogstens 28 dagen oud, hoogstens 2 jaar vooruit. Anders tonen we niets.
- **Ochtendmelding** met web push (gratis, geen app store nodig). Op iPhone alleen vanaf het beginscherm (iOS 16.4+).
- **Wekker = pg_cron in Supabase**, elke 5 minuten: Vercel Hobby kan maar een keer per dag. Het adres `/api/reminders/send` heeft geen geheim: het neemt niets aan, zegt niets terug en verstuurt alleen wat op dat moment toch moest, elk hoogstens een keer per dag. Geheimen horen alleen in omgevingsvariabelen, dus niet in de database.
- Rustdag of al getraind: geen melding. Hevy niet bereikbaar: om de 5 minuten opnieuw, tot 2 uur na het tijdstip. Toestel weg (404/410): adres wordt gewist.
- Het push-adres komt van de browser. De server post alleen naar de diensten van Apple, Google, Mozilla en Microsoft.

## D27. Nieuw logo (2026-12-20)

- Ontwerp van Simon: een halter met een roos in het midden. Gekozen versie (B): grotere roos met een stip, een dikke schijf per kant, en blauw. Rood betekent in de app verwijderen en zou naast een gehaalde set als een fout lezen.
- Een tekening voor alles (`lib/logo.tsx`): app-icoon, welkomstscherm en favicon. Naast een gehaalde set staat alleen de roos.

## D28. Hits ook bij voorbije dagen (2026-12-20)

- Vraag van Simon: gisteren toonde nog "Legs done" zonder hits. Today en Plan gebruiken nu voor elke voorbije dag dezelfde kaart.
- De targets van die dag worden opnieuw berekend met de geschiedenis, nacht, keuze en eigen aanpassingen van toen, maar met de routine en instellingen van nu. Een routine die sindsdien veranderd is, kan dus een ander doel geven. Eigen aanpassingen van voor 20 december zijn niet bewaard.
- Plan toont de sets meteen en vraagt de hits pas op als je een dag opent (`/api/hits`), want dat kost een Hevy-verzoek per oefening.
- Onderaan Plan staat vandaag alleen zolang de training nog moet gebeuren en er geen andere dag gekozen is: Plan is om te plannen.
- Oefeningen zonder reps (plank, lopen) staan er met alleen hun naam.

## D29. Kortere notities in Hevy, warm-ups zelf kiezen (2026-12-20)

- Stijl van Simon: `Set 1: 🎯 82 x 6`. Zonder de vorige keer, want die toont Hevy zelf tijdens de training. Wijzigt het formaat uit D10.
- **Warm-ups kiest de gebruiker zelf.** HIT toont en schrijft er geen, tenzij "Advise warm-ups" aanstaat in Settings (standaard uit). Dan: `Warm-up: 🔥 42.5 x 5`.
- HIT herkent zijn eigen regels aan het volledige formaat, zodat eigen tekst met een emoji blijft staan, en ook nog de oude regels met `| 🎯`. Die worden bij de volgende Add to Hevy vervangen.
- Eigen aanpassingen blijven nu 14 dagen bewaard. Eerst verdwenen ze bij de volgende Add to Hevy, waardoor de hits van gisteren achteraf konden veranderen. De notities zelf worden gewist bij de eerste Add to Hevy op een latere dag.

## D30. Na de eerste week gebruik (2026-12-21)

Keuzes van Simon uit uitgetekende opties, na een training met de app.

- **Een mindere sessie verandert het niveau niet.** Was het gewicht een keer lager, en waren minstens 2 van de 3 sessies ervoor zwaarder, dan gaat het doel terug naar het gewicht van daarvoor, met de gemiddelde reps van de laatste 3 keer daar (binnen 6 sessies, hoogstens de bovengrens). Twee keer na elkaar lager is het nieuwe niveau, en na meer dan 21 dagen pauze geldt de regel niet. Hoger telt meteen. Altijd het gemiddelde nemen bleek op echte geschiedenis slechter te voorspellen.
- Na een slechte nacht blijft "Match last time" letterlijk de vorige keer.
- **Records eerst** na de training: "3 PRs", dan "5 targets hit, 5 matched last time". Even goed als vorige keer krijgt een "=" in plaats van een lege ring. Minder dan vorige keer noemen we niet in de kop, de lege ring staat wel bij de set. PR = zelfde regel als Progress (beste est. 1RM of zwaarste set, een keer per oefening). Hevy telt per soort record en komt daardoor hoger uit.
- **Train anyway** op een rustdag: `day_choices.choice = 'own'`, de training staat in `schedule_overrides`. Ze geldt alleen vandaag; de rotatie gaat vanaf die training verder. Move en Skip bestaan op zo'n dag niet, alleen Undo.
- **Vaste dagen** naast de rotatie (`settings.plan_mode`, `settings.week`, maandag eerst). Een gemiste dag verschuift niets. Move kan alleen als morgen vrij is. Bij de eerste keer omschakelen neemt de week over wat de rotatie voor de komende 7 dagen had. Beide blijven bewaard.
- **Eigen stijl voor de notities** (`settings.note_style`): vier vaste of eigen tekst met `{set}` en `{goal}`. HIT onthoudt met welke stijlen het echt geschreven heeft (`note_styles_used`) en herkent alleen regels die daar volledig aan voldoen. Zo blijft een eigen regel als "Set 1: 82 x 6" staan zolang HIT nooit in die stijl schreef.
- **Melding na de training**: de bestaande wekker vraagt elke 5 minuten per gebruiker met deze melding de nieuwste training op (1 verzoek). Geen webhook: de vorm en ondertekening daarvan zijn niet nagekeken, en die vraagt instellingen in de Hevy-app. Alleen trainingen die minder dan 3 uur geleden zijn opgeslagen, elk een keer. Het adres is openbaar, dus per gebruiker hoogstens een keer per 4 minuten.
- **Settings inklapbaar**, alles dicht bij het openen, met de huidige keuze naast elke titel.

## D31. Melding en Plan korter (2026-12-23)

Na een training met de melding aan, op vraag van Simon.

- **Melding na de training: alleen het resultaat.** Titel "3 PRs", eronder "6 targets hit, 2 matched last time". Dat de training gedaan is, staat er niet meer in. Zonder PR's schuiven de targets naar de titel. Is er niets voor de tweede regel, dan staat daar de naam van de training, want een lege tekst zou de tekst van de ochtendmelding krijgen.
- **Plan toont niet meer wat je vandaag moet doen.** Dat staat op Today. Tik je in Plan op vandaag, dan zie je alleen de naam met een link naar Today. Vervangt het punt over vandaag onderaan Plan in D28. Train anyway op een rustdag blijft.

## D32. Soft glass als stijl (2026-12-23)

Keuze van Simon uit drie mock-ups in de stijl van Liquid Glass (alleen balken, zacht glas, helder glas).

- **Settings > Appearance > Style: Classic of Soft glass**, los van System, Light en Dark. Classic blijft de standaard en is ongewijzigd. Bewaard per toestel in de cookie `hit_look`; `data-look` staat op `<html>` voor de eerste weergave.
- De regel "geen verlopen" geldt niet voor de achtergrond van Soft glass: glas heeft iets nodig om doorheen te kijken. Alleen blauw en groenblauw uit de ringen, geen paars.
- Alleen de zwevende balken en pop-ups maken wazig wat erachter zit. Kaarten zijn enkel doorschijnend: de achtergrond is al zacht, scrollen blijft licht, en een kaart met `backdrop-filter` zou de pop-ups die erin openen vasthouden.
- De balken zijn matter dan in de mock-up (80%), zodat labels leesbaar blijven als er tekst onder schuift. Achter "Add to Hevy" en andere knoppen onderaan vervaagt de inhoud, anders zijn een grijze knop of een foutmelding niet te lezen.
- Het licht dat Apple aan de randen breekt, kan een webpagina op iPhone niet. Niet nagebootst.

## D33. Soft glass standaard, eigen rep range per oefening, geen trainingsdoel meer (2026-12-23)

Wensen van Simon na het eerste gebruik van Soft glass op zijn iPhone.

- **Soft glass met System is de standaard**, ook voor wie nooit iets koos. Classic blijft te kiezen. Wijzigt D32.
- **Zwarte balk boven de app.** iOS kleurt de statusbalk van een app op het beginscherm met wat het bovenaan de pagina vindt. In Soft glass was de body doorschijnend, de achtergrond bijna zwart, en zette Next.js zijn eigen `theme-color` (die van Classic) terug achter de onze. Bronnen zijn het niet eens waar iOS precies naar kijkt, dus geven `html`, `body`, de vaste achtergrond en `theme-color` nu allemaal dezelfde volle kleur, en begint de achtergrond met die kleur. De tags komen daarom uit het script in `lib/theme.ts`, niet uit `viewport`.
- Niet gekozen: `black-translucent` (pagina loopt door onder de klok). Daarvan zijn in iOS 26 fouten gemeld met een strook die leeg blijft, en het geldt pas na opnieuw toevoegen aan het beginscherm.
- **Eigen rep range per oefening** (`exercise_rep_ranges`), in Settings > Training > Custom rep ranges en in het infovenster van een oefening op Today. Volgorde: eigen range, dan die van de routine in Hevy, dan de standaard uit Settings. De range in Hevy zelf verandert niet. Alleen voor oefeningen waar gewicht bij kan. Zoeken op naam of spiergroep en filteren per spiergroep, zoals bij Progress. SLDL, RDL en OHP vinden de volledige naam, ook bij Progress.
- **Cut, Maintain, Bulk is weg.** Het veranderde sinds D26 niets meer. De onboarding heeft nu 3 stappen; de mapstap bewaart de tijdzone en lb voor Amerikaanse gebruikers. De kolom `settings.goal` blijft ongebruikt staan.

## D34. Rustig terugkomen, weekoverzicht en delen (2026-12-24)

Drie wensen van Simon, gekozen uit een lijst met ideeën.

- **Pauze = 14 dagen zonder krachttraining.** Het telt per workout: is Upper al geweest, dan krijgt Lower ook nog de kaart. Een routine die maar eens in de twee weken komt is geen pauze, en een gelogde looptraining beëindigt er geen.
- **Ease back in staat vooraf aangeduid**, omdat een rep meer na een pauze te zwaar is. Ongeveer 10% lichter met evenveel reps, vanaf 42 dagen 20%. Is een gewichtsstap al te groot, of is er geen gewicht, dan gaan de reps omlaag.
- **Daarna terug naar het oude niveau**, als het lichtere target gehaald is. Niet na 42 dagen of meer, en niet als die dag "Continue as planned" gekozen was. Wijzigt D29 niet: twee keer na elkaar lichter blijft het nieuwe niveau.
- Geen nieuwe waarde in de database: na een pauze betekent `train` "Continue as planned", en al de rest "Ease back in". Is het ook een slechte nacht, dan staat alles in een kaart, met Move en Skip.
- **Weekoverzicht** (`/progress/week`): deze en vorige week. Trainingen, sets, volume en records komen uit de opgeslagen trainingen. De targets worden zoals op Today opnieuw nagerekend bij Hevy, dus alleen voor twee weken. Bovenaan Progress, en op zondag en maandag ook op Today.
- **Delen**: de afbeelding (1080 x 1350) wordt op de telefoon zelf getekend en gaat nergens heen voor iemand deelt. Nooit slaap, gezondheid of een naam erop. Kan een browser niet delen, dan staat er "Save image".

## D35 (2026-12-26): Android-terugknop sluit de sheet

- **Een extra stap in de geschiedenis zolang een sheet open is**, alleen op Android (`lib/sheet-back.ts`). Op iPhone verandert niets.
- **De router merkt de stap niet**: de stap van de pagina zelf is intussen leeg, en die slaat Next.js over. Wat de router intussen schrijft, wacht tot de extra stap weg is. Bij een update van Next.js: `tests/e2e/sheet.spec.ts` draaien.
- **Testpagina alleen in `next dev`**: `app/dev-sheet/page.dev.tsx`. De extensie `.dev.tsx` telt niet mee in een build.

## D36. Tab Muscles: hoe fris is elke spier (2026-12-27)

Opdracht van Simon. Alles staat in `lib/freshness.ts`, met de 16 uur en de grenzen als constanten bovenaan.

- **Punten**: werkset = 1 voor de hoofdspier, 0,5 voor elke helpende spier, warm-up 0. Gewicht telt niet. Elke training halveert per 16 uur, over de laatste 7 dagen. Rood boven 1, oranje van 0,5 tot en met 1, groen eronder. Gerekend vanaf het begin van de training.
- **De 16 uur en de kleuren zijn een eigen schatting**, geen onderzoek. Dat staat ook in de app. Keuze van Simon: 16 uur houden en uitleggen dat 6 sets pas na ongeveer 57 uur groen zijn, terwijl Refalo et al. herstel binnen 48 uur waarschijnlijk vonden.
- **Bronnen gecontroleerd.** Pelland et al. (doi 10.1007/s40279-025-02344-w): halve sets pasten het best, maar dat gaat over volume voor groei en kracht, niet over herstel. Refalo et al. (doi 10.1186/s40798-023-00554-y): 24 mensen, 6 sets bench press aan 75%, gemeten met de snelheid van de stang; spierpijn was er na 48 uur nog wel.
- **Neck en full body** staan niet op het lichaam. Keuze van Simon: hun helpende spieren tellen wel voor 0,5. Is er geen enkele spier op het lichaam, dan staat de oefening bij "Not counted", net als "other". Cardio telt niet en staat nergens.
- **Rood** is in de app verder alleen voor verwijderen. Hier vroeg Simon het voor "not ready". Kleur is nooit het enige signaal: oranje heeft strepen, rood ruitjes, en de lijst "All muscles" toont het in woorden.
- **De lijst "All muscles"** is er extra bij: kleine spieren zijn op 320 px smaller dan een vinger. Op het lichaam is het tikvlak wel breder dan de spier zelf.
- **"Fresh from" is naar boven afgerond op een uur**: het is een schatting en belooft zo nooit te vroeg.
- **Eigen tekening** in `lib/body-map.ts`: punten voor een helft, de andere helft is het spiegelbeeld.
- **Helpende spieren** staan in `exercise_info.secondary_muscles` (migratie `0013`). `null` = nog niet opgehaald. De eerstvolgende synchronisatie vult dat in een keer aan uit Hevy's lijst met 100 oefeningen per aanvraag, en haalt alleen op wat daar niet in staat. Is Hevy bezet, dan werkt de rest gewoon en probeert de app het bij de volgende controle opnieuw.
- `muscleOf()` en de zes groepen van Progress zijn niet gewijzigd.

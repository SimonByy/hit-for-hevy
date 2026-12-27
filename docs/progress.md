# Voortgang

## 2026-12-17: Stap 0

- Docs gelezen (Overview, Authentication, Rate limits, OpenAPI, Developer terms, Labs). Webfetch kreeg alleen een lege JS-shell; gelezen via een echte browser en `/openapi.json`.
- Bevindingen in `decisions.md` (D1 tot D11), risico's in `issues.md`.
- Proefscript `proof/hevy-proof.mjs` geschreven (syntax gecontroleerd, nog **niet** uitgevoerd: wacht op OAuth-app van Simon).
- Belangrijkste verschillen met de opdracht: geen PKCE, geen `scope`-parameter (scopes per app), notities per oefening zijn `pinned_notes`, PUT vervangt de hele routine, Simon heeft Pro nodig voor de app maar gebruikers niet.

### Proef (3 runs)
1. 403 op routinemappen: app had `modify-workout` i.p.v. `modify-routine`. Nieuwe app met de juiste 3 scopes.
2. 400 op PUT: Hevy weigert `rep_range: null` (spec-fout). Script laat het veld weg als het leeg is.
3. **Geslaagd**: koppelen, mappen en routines lezen, testroutine (kopie van "Upper", 12 oefeningen) bijwerken met alleen notities, vers ophalen en vergelijken (identiek), undo (notities exact terug). Echte routines alleen gelezen.

Reflectie: de docs waren correct over scopes; de spec is fout over `rep_range` bij PUT. Les: altijd vers ophalen en vergelijken na schrijven, zoals de opdracht vraagt — dat ving hier precies het soort verschil op dat we zouden missen.

Status: stap 0 klaar. Wacht op akkoord voor fase 1.

## 2026-12-17: Fase 1 (koppelen, map, weekdagen)

Gebouwd (Haiku-agents: scaffold, server, schermen, review; ik: schema, infra, controle, fixes):
- Supabase `hit-for-hevy` (eu-central-1) met `users`, `settings`, `exercise_steps`, `weekly_schedule`; RLS aan, geen rechten voor anon/authenticated.
- OAuth met `state`, tokens AES-256-GCM, eigen HMAC-sessiecookie, refresh met lock en save-before-use.
- Schermen: Connect (toestemming + disclaimer), Goal, Folder, Week, Today (routine of "Rest day"), Plan, Settings met "Disconnect and delete my data". Tab bar, grote titel die inklapt, inset grouped lists, segmented controls, bottom sheet, licht/donker, safe areas, manifest en icoon.

CHECK:
- Vitest 53/53, Playwright 10/10 (connect + guard, licht en donker), typecheck, lint, build groen.
- Handmatig met Simons account op 390 x 844 in licht en donker: koppelen, onboarding, Today ("Legs" op donderdag), Plan, Settings. Tokens staan versleuteld in de database.
- Cross-origin PUT/POST → 403.
- Review-agent: geen beveiligingsfouten; 9 punten. Opgelost: (1) nieuwe refresh token 3x proberen op te slaan en lock houden, (2) alleen 400/401 van het tokenendpoint = ontkoppeld, 5xx/429 niet, (3) weekschema eerst upsert dan delete, (4) timeouts van 10 s op Hevy-calls, (5) settings valideren vóór schrijven, (6) mapwissel ruimt dagen buiten de nieuwe map op in dezelfde request, (7) wachtende requests nemen het over als de lock vrijkomt zonder nieuwe token, (8) Apple Health-rij verborgen tot fase 3. Niet gedaan: (9) disclaimer op elk onboardingscherm; staat op Connect (eerste scherm) en in Settings.
- Fout gevonden en opgelost: Next 16 `cacheComponents` weigerde `Date.now()` in de sessiecheck → `await io()`.

Reflectie: Haiku bouwde snel en volgens spec, maar las niet alles in de echte runtime (Date.now-fout zag pas in de browser). Review vond echte randgevallen rond éénmalige refresh tokens; die zijn het belangrijkst voor "werkt zonder mijn hulp". Eigen fout: bij een handmatige test heb ik per ongeluk het weekschema leeggemaakt (same-origin fetch slaagt natuurlijk); meteen hersteld. Les: schrijvende tests nooit op echte data in de browser.

Live: https://hit-for-hevy.vercel.app (Vercel CLI, `.vercelignore` sluit proof/ en .env* uit). Secrets in Vercel door Simon gezet. Productie getest: redirects, manifest, icoon, state-cookie `Secure; HttpOnly`, Hevy-toestemmingsscherm toont exact de 3 scopes, koppelen → Today ("Legs").

Open: tweede Hevy-account laten koppelen (done-criterium 1), testroutine "HIT proof" en oude OAuth-app verwijderen in Hevy.

Status: fase 1 klaar. Wacht op akkoord voor fase 2.

## 2026-12-17: Fase 2 (regels, schrijven naar Hevy, Undo)

Gebouwd (Haiku: regels test-first, schrijven/Undo/Today, review; ik: setvolgorde-verificatie, D13, back-uptabel, controle, fixes, echte test):
- `lib/progression.ts` (D13), `lib/notes.ts` (formaat, merge, strip), `lib/routine.ts` (PUT-body, vergelijken), `lib/targets-server.ts`, `lib/write-server.ts`.
- `note_backups` (notes_before/after, same-day Undo, oudere dagen worden opgeruimd).
- Today: per oefening Last en doel, sheet met één zin uitleg + gewichtsstap per oefening, vaste knop Add to Hevy, bevestiging met Undo.

CHECK:
- Vitest 137/137 (alle 11 regelrijen uit "Tests" die bij fase 2 horen, plus "seat 4", twee keer schrijven, Undo-randgevallen). Playwright 10/10. Typecheck, lint, build groen.
- Echte test op "HIT test (safe to delete)" (kopie van Upper met superset, rep range 6-10, "seat 4"): na Add to Hevy alleen notities anders (rechtstreeks in Hevy nagekeken), "seat 4" en Simons eigen notities blijven staan, tweede keer "unchanged", Undo exact terug. Na de review-fixes opnieuw getest: zelfde resultaat. Upper en Legs niet aangeraakt.
- Review-agent: write-pad correct; Undo had echte problemen. Opgelost: (1) Undo wist geen tekst meer die de gebruiker na het schrijven toevoegde, (2) oefeningen matchen op template id (verplaatsen in Hevy breekt Undo niet), (3) een PUT die time-out geeft houdt de back-up undoable, (4) "unchanged" geeft de bestaande Undo terug, (5) uitleg in lb-modus in lb, (6) updates op note_backups ook op user_id, (7) alleen de laatste wijziging is undoable, (8) notities zonder doelregels blijven exact, (11) back-ups van vorige dagen worden gewist, (12) cache van oefentypes per gebruiker, (13/14) opruiming en `role="status"`.
- Live gezet; productie toont de targets voor Legs.

Reflectie: Haiku haalde de regels in één keer correct (TDD hielp), en ving zelf een fout in mijn eigen opdracht (88.5 ligt niet op het 2,5-raster). De zwakke plek zat in Undo bij randgevallen: precies wat een review-agent goed vindt en een happy-path-test niet. De testroutine in Hevy was waardevol: hij bewees dat Hevy notities en `rep_range` ongewijzigd teruggeeft, zodat de vergelijking na schrijven niet vals alarm geeft.

Open: gewichtsstap staat op 5 kg in Simons Settings (warm-ups ronden af op 5). Testroutine "HIT test (safe to delete)" mag weg in Hevy.

Status: fase 2 klaar. Wacht op akkoord voor fase 3.

## 2026-12-17: Tussendoor (feedback Simon)

- Steppers: het getal is nu typbaar (rep range 1-100, gewichtsstap met decimalen, "2,5" en "2.5"), begrensd en From ≤ To. Getest: 150 → 100.

## 2026-12-17: Fase 3 (slaap en herstel, endpoint, Opdracht, Rough night)

Gebouwd (Haiku: onderzoek Opdrachten + Life Dashboard, regels test-first, endpoint/schermen, review, fixes; ik: D14, schema, docs/shortcut.md, controle, live tests):
- `lib/recovery.ts` (slechte nacht, baseline 28 d / 14 metingen / zelfde bron, Rough night), `lib/schedule.ts` (Move/Skip/Undo op datums), `lib/health.ts` (3 formaten: opdracht, Opdracht, Life Dashboard Companion).
- `POST /api/health` (Bearer-token, hash, rate limit 30/10 min, 256 KB, max 60 dagen, zelfde datum+bron overschrijft en vult aan), Settings → Apple Health (toestemming, token één keer tonen, Install Shortcut, Last received, Android onder Advanced, disconnect).
- Today: Last night Poor/Okay/Good + Apple Health-regel, Rough night met Match (voorgeselecteerd) / Move (met preview) / Skip / Train, Undo dezelfde dag; schema via overrides per datum.

CHECK:
- Vitest 262/262 (alle slaap- en schemarijen uit "Tests"), Playwright 16/16 (incl. 401 zonder of met foute token en token in URL). Typecheck, lint, build groen.
- Live op localhost met echte database: Opdracht-formaat (overlap niet dubbel), specformaat, foute datum/waarden geweigerd, aanvullen per veld, 4u30 → Rough night, Match → doelen = basis, Move-preview + bevestigen + Undo (weekschema ongewijzigd), Move geweigerd zonder Rough night (409), dubbele Move-tik → 200/409, burst van 35 → precies 30 doorgelaten. Licht en donker op 390 x 844. Testdata daarna gewist, schema hersteld.
- Bug zelf gevonden: Rough night verdween als er eender welke workout vandaag gelogd was → nu alleen de geplande routine.
- Review: 13 punten (o.a. Android-dutje overschreef de nacht, nacht zonder slaapfases = 0 min, dubbele Move-tik, Hevy-storing brak Today, Move zonder Rough night, rate-limit race). Alle opgelost en de DB-paden live getest.
- Live gezet; `/api/health` geeft 401 zonder token in productie.

Reflectie: de pure regels waren in één keer goed; de fouten zaten in de randen (dataformaten van echte apparaten, gelijktijdige verzoeken, "gelogd" te ruim). Live testen tegen de echte database vond wat unit tests niet konden. De Opdracht kan ik niet zelf maken (Apple-ondertekening); de stappen zijn zo concreet mogelijk, maar niet alle actienamen kon ik bij Apple verifiëren.

Open: Simon bouwt de Opdracht en deelt de iCloud-link → `NEXT_PUBLIC_SHORTCUT_URL` in Vercel. Tweede Hevy-account testen. Daarna fase 4.

Status: fase 3 klaar. Wacht op akkoord voor fase 4.

## 2026-12-18: Afwerking na feedback Simon

- Eerste start: /welcome (icoon, naam, slogan, 3 punten, Get started) → Sign in with Hevy (Hevy-account = HIT-account, geen apart wachtwoord) → Goal, map, week, Apple Health (stap 4 van 4, optioneel). Na de Hevy-login: Continue → groen vinkje + knop "Open HIT".
- Onderste balk: safe-area zat binnen de 49 px van de balk, waardoor icoontjes erboven uitstaken; nu eronder. De Add to Hevy-balk staat er correct boven.
- Today: sync-knop rechtsboven (start de Opdracht opnieuw); automatisch starten bij openen blijft.
- Apple Health-scherm opgeruimd, status in Settings (Not connected / Waiting for data / groen Connected), "How do you feel?", Appearance System/Light/Dark, nieuw app-icoon (pijl in de roos).
- Opdracht definitief via iCloud-link (D18) en zonder automatisering (D19).
- Haiku-agents liepen tegen hun weeklimiet; deze ronde zelf afgewerkt. Vitest 291/291, Playwright 40/40, build groen, live.
- Niet nagekeken in de browser: ingelogde schermen na deze ronde (sessie in de testbrowser verlopen); controle op Simons iPhone.

## 2026-12-18: Fase 4 (afwerking, README, screenshots)

- Screenshots in `docs/screenshots/` (390 × 844 @3x, licht en donker) met `scripts/screenshots.mjs`. Voor een trainingsdag: `HIT_DEV_NOW` pint de klok, alleen buiten productie.
- Fouten: eigen `app/error.tsx` (Try again) en `app/not-found.tsx`. Foutteksten niet meer rood (rood alleen voor verwijderen).
- Uitlegvenster: iOS-sheetkleuren, zodat groepen in donkere modus zichtbaar zijn; uitleg gebruikt ×, de Hevy-notitie blijft x volgens het formaat.
- Onderste balk ondoorzichtig (geen glaseffect).
- Review (aparte agent) verwerkt: oude "Connect Hevy"-teksten, tikdoel 44 px, Apple Health-stap stuurt door naar een ontbrekende stap, dubbele refresh weg.
- Bewust niet overgenomen: het token in de `shortcuts://`-link (gaat alleen naar de Opdrachten-app, nooit naar een server of browsergeschiedenis; D19) en het automatisch starten van de Opdracht (expliciete wens van Simon).
- Nog open: sheet zet de pagina erachter niet `inert` (schermlezer); backfill `onboarded_at` niet nodig (enige gebruiker is al klaar).
- README in het Engels, lokale git-repo met eerste commit. Vitest 291/291, Playwright 40/40, build groen, live.
- Openbare repo: https://github.com/SimonByy/hit-for-hevy (commits op SimonByy, GitHub-noreply-adres).
- **Fase 4 goedgekeurd door Simon op 2026-12-18.**
- Rest: controle op Simons iPhone (tab bar, sync-knop, onboarding), test met een tweede Hevy-account, inzending Hevy Labs vóór 16 januari 2027.

## 2026-12-18: Feedback na test op iPhone

- Blauwe knop onderaan (o.a. Plan → Folder, Settings → Apple Health) zat onder de tab bar. De tabs-layout zet nu `--tab-offset` en `--bar-safe`, zodat `BottomBar` erboven staat.
- Sync-knop en automatische sync volgen nu de server (er bestaat een Apple Health-token) en niet alleen localStorage. De Home Screen-app heeft een eigen opslag, los van Safari, en zag de knop daarom niet.
- Today toont na een gelogde training "Done for today", de volgende training en dat de doelen eronder voor de volgende keer zijn.

## 2026-12-18: Ringen, dagwissel en plan-voorbeeld (variant B, gekozen door Simon)

- "Last night" op Today: drie ringen (slaap tegenover 8 u; HRV en rusthartslag tegenover het eigen 28-dagen-gemiddelde van dezelfde bron, minstens 14 waarden, anders "Learning your normal"). Volle ring = je normale waarde of beter; leeg na 2 SD de verkeerde kant op. Teksten: "your normal", "above/below your normal". Geen vergelijking tussen mensen of merken, geen medische uitspraak. Footer toont wanneer Apple Health-data het laatst binnenkwam.
- Today na een gelogde training: "{routine} done", "Next {routine} targets" en de volgende training; de doelenlijst is dan weg.
- Dagwissel in het midden van de navigatiebalk ("‹ Today ›", neutraal grijs, geen blauw op verzoek van Simon) en vegen (vinger naar links = volgende dag). Tot 7 dagen terug en vooruit. Voorbije dagen tonen wat er in Hevy gelogd is; komende dagen lege ringen en een link naar de doelen.
- Voorbeeld van later (`/today/[date]/targets`): Rough night (= Match last time) en Good night (gewone progressie), alleen lezen; Add to Hevy blijft alleen op de dag zelf. Staat dezelfde routine nog op een eerdere dag, dan "After today / After Thursday".
- `loadRoutinePreview` vraagt Hevy één keer per oefening en rekent beide plannen.
- TabBar leest het adres nu binnen Suspense (nodig voor de datumpagina's met cacheComponents).
- Vondst: er staan 0 Apple Health-samples in de database en `last_received_at` is leeg; de Opdracht heeft nog nooit data afgeleverd. Vercel Hobby bewaart maar 1 uur logs, dus de oorzaak moet live nagekeken worden terwijl Simon de Opdracht start.
- Vitest 307/307, Playwright 40/40, build en lint groen.
- Review (aparte agent) verwerkt: vegen werkt niet meer als een venster open is (ook niet op de donkere achtergrond), niet op de schermranden (iOS-terugveeg) en niet op segmented controls; pijltjes 44 px breed; foutafhandeling op de voorbeeldpagina; rode foutrijen elders in de app niet meer rood; regeleinden hersteld.
- Bewust gelaten: voorbije dagen zonder gelogde training tonen de titel uit het huidige schema (na een schemawijziging kan dat afwijken). Laag risico, want gelogde trainingen tonen altijd hun echte naam.
- Sets aanpassen voor Add to Hevy: tik op een set, pas gewicht (in stappen van de oefening) en reps aan, of kies "Use the suggested target". De rij toont "your change". De server neemt de aanpassingen mee (zod-validatie: max 300, 0 tot 1000 kg, 1 tot 200 reps, gewicht alleen bij oefeningen met gewicht) en bouwt die notities opnieuw. Aanpassingen blijven tot je Today verlaat.
- Vitest 311/311, Playwright 40/40, build en lint groen.
- Apple Health werkend gekregen met Simon: Garmin schreef na een iOS-update niets meer naar Gezondheid; de gedeelde Opdracht vond Garmin-slaap niet met "Einddatum is vandaag" (nu "Begindatum ligt in laatste 2 dagen"); server telt alleen de laatste nacht; filter rusthartslag aangepast. Eerste meting 2026-12-18: slaap en rusthartslag binnen, HRV leeg. Nieuwe iCloud-link in NEXT_PUBLIC_SHORTCUT_URL.
- Uitgelogd in de beginscherm-app: de app haalde een in Safari goedgekeurde login alleen op het Connect-scherm op. Na een koude start (welkomstscherm) gebeurde dat nooit. HandoffClaim staat nu in de root layout en haalt een openstaande login op, op elke pagina. E2E-test toegevoegd. Playwright 44/44, Vitest 312/312.
- Tweede gebruiker aangemeld op 2026-12-18: eigen Hevy-id, eigen map en routines; de gelijke mapnaam komt doordat haar routines een kopie zijn van die van Simon. Geen datalek. Wel gevonden: na Continue en daarna Back bleef de onboardingknop uitgeschakeld, want Next bewaart met Cache Components de toestand van een pagina (Activity). Opgelost in GoalForm, FolderPicker, ScheduleEditor en OnboardingHealth; nagespeeld in de browser met onderschepte opslag.
- 2026-12-19: Opdracht faalde bij de tweede gebruiker op het bewaren van `hit_token.txt` ("Locatie bestaat niet"). HIT geeft nu bij elke start een verse sleutel mee (D20, migratie 0006). Getest met echte server-code: nieuwe sleutel 200, vorige 401, uitgelogd 401. Vitest 312/312, Playwright 44/44. Nog te doen: de gedeelde Opdracht zonder bestanden, en een test op een iPhone.
- 2026-12-19: sync zonder bestanden werkt op Simons iPhone (sleutel en meting binnen 1 s, 200). Daarbij gevonden: met "laatste 2 dagen" kreeg de nacht van gisteren de datum van vandaag (twee dagen met identieke waarden). De server telt slaap nu alleen als de laatste nacht eindigde op de verstuurde datum (offset van de telefoon); anders vervalt ook de meegestuurde rusthartslag. Vitest 314/314.
- 2026-12-19: hulp bij "Opdrachten heeft geen toegang tot je Slaap-gegevens" op het Apple Health-scherm (HealthAccessHelp) en "Tap Allow" bij Connect. Alleen de gebruiker kan die toegang geven; iOS laat geen app dat zelf aanzetten.
- 2026-12-19: keuze iPhone/Android met uitleg per toestel in onboarding en Settings (D21). Hele route getest met een tijdelijke gebruiker in de echte database (daarna verwijderd): sleutel, test ping, 7 dagen tegelijk (>1 MB), losse rusthartslag, dutje, en de melding dat data aankwam. Sync van de tweede gebruiker werkt.
- Review (aparte agent) verwerkt: nacht in twee delen opgeteld (kopie van een ander toestel niet), dutje overdag nooit als nacht, rusthartslag van vandaag blijft bij oude slaap, hulp voor Opdrachten alleen bij wie de Opdracht gebruikt. Bewust niet: sleutel in `shortcuts://` (D16) en verse sleutel per sync (D20). Bekend: komen twee delen van een nacht in aparte zendingen, dan telt het langste deel. Vitest 324/324, Playwright 44/44.
- Deze repo is openbaar: geen namen, gebruikersnamen of gezondheidswaarden van gebruikers in notities of commits.

## 2026-12-19: Progress, Goals, vier tabs en ringen naast elkaar

- Tabs: Today, Plan, Progress, Goals. Settings achter het tandwiel rechtsboven; Back gaat naar de tab waar je vandaan kwam. Sync-knop staat nu linksboven.
- Back op de doelenpagina gaat altijd naar Today. Drie ringen naast elkaar, naam in de ring, ook op 320 px.
- Progress: zoeken, filters in lagen, vier weergaven, samenvatting in een regel, punt aantikken voor datum en sets. Goals: kracht (est. 1RM) en lichaamsgewicht, met eigen log. Keuzes in D22, migratie 0007.
- Getest: volledige import van een echte geschiedenis (aantal gelijk aan Hevy), twee waarden met de hand nagerekend, bijwerken via events laat elke training gelijk, twee syncs tegelijk botsen niet. Goals met een tijdelijke gebruiker: 70 naar 100 bij 80 = 33%.
- Review (aparte agent) verwerkt: slot langer dan de langste aanvraag en alleen door de eigenaar vrijgegeven, exacte waarde blijft bij bewerken, scrollen over de grafiek kiest geen punt, volledige herlaadbeurt na Disconnect. Bewust niet: overall strength alleen delen door de lifts van die week; dat telt dezelfde winst dubbel op als lifts in verschillende weken getraind worden (test toegevoegd).
- Screenshots: ringen met voorbeeldwaarden, Progress en Goals met een verzonnen gebruiker (`SET=progress`).
- Vitest 356/356, Playwright 48/48.

## 2026-12-19: Rotatie, weekstrip en verfijning van Progress en Goals

- Plan: weekstrip (vorige week tot twee weken vooruit), detail per dag, rotatie bewerken (toevoegen, wisselen, verplaatsen, verwijderen). Today, Move en Skip gebruiken dezelfde regels (D23, migratie 0008).
- Doelen geopend vanuit Plan gaan met Back terug naar Plan, vanuit Today altijd naar Today.
- Progress: filterlagen in een kaart met scheidingslijnen, metric altijd precies een keuze, week aantikken filtert "Your main lifts".
- Goals: zoekveld met rand en icoon, laatst gebruikte gewicht met datum, "Log bodyweight" als rustige knop.
- Getest in de browser op 390 en 320 px, licht en donker, met een echte geschiedenis: de volgende week wisselt elke dag af, zonder rustdagen.

## 2026-12-19: Nieuwe look voor Progress, donkere modus en Plan

- Keuzes van Simon uitgewerkt (D24). Kaarten zijn op elk scherm nu even breed.
- Gevonden bij het bekijken: Core toonde bovenaan een ander percentage dan de enige lift eronder (beste week tegenover laatste dag). Beide rekenen nu per week; test toegevoegd.
- Bekeken op 390 px donker en licht, en 320 px donker.

## 2026-12-19: Strength voorop, 1 week en pop-up (D25)

- Uitgewerkt en bekeken op 390 px donker en licht, en 320 px donker. Lijst en pop-up tonen hetzelfde percentage.
- Gevonden tijdens het testen: pagina's mislukten als de Hevy-sleutel net vernieuwd werd. Oorzaak en oplossing in D25.
- Periodes staan nu onder de tabs en blijven staan bij het scrollen (D25).

## 2026-12-19: Extra gewicht bij lichaamsgewicht, Move en Skip in de app

- Fout: Hevy noemt het type `bodyweight_weighted`, de app kende alleen `bodyweight_reps`. Zulke oefeningen kregen geen targets. Nu wel; 0 kg en geen gewicht zijn daar hetzelfde. Nagekeken met drie oefeningen uit een echte geschiedenis. Assisted blijft zonder target (meer gewicht is daar juist makkelijker) en dat staat er nu ook bij.
- Move, Skip, Undo, Match en Train doorgeklikt op een nagebootste trainingsdag: Today en Plan volgen allebei, een tweede keuze wordt geweigerd, Undo herstelt alles. Testrijen verwijderd.
- Niet te testen: Android met een echt toestel, en een nieuw Hevy-account met weinig trainingen.

## 2026-12-19: Zoektocht naar zeldzame fouten

- Aanpak: willekeurige invoer door de rekenregels (`lib/random-input.test.ts`, loopt nu altijd mee) en een nagebootste Hevy op de eigen computer, met tijdelijke gebruikers: nieuw account, lb, vreemde routines, schrijven en Undo, en een Hevy die faalt of traag is. 88 controles.
- Gevonden en opgelost:
  - Rotatie met dezelfde training twee keer en rustdagen: de plek was soms dubbelzinnig. De dagen tussen de trainingen beslissen nu.
  - Dezelfde oefening twee keer in een routine: de tweede kreeg de geschiedenis van de eerste.
  - Na een mislukte "Add to Hevy" stond er na herladen toch "Added to Hevy".
  - Set van 0 reps telde als basis. Training met een datum in de toekomst telde mee in Progress.
  - Overschakelen naar lb gaf stappen van 5.5 lb; nu 5 lb (ook per oefening). Nieuwe gebruikers in de VS starten in lb.
  - De tijdzone werd alleen bij het instellen bewaard; nu volgt ze de telefoon.
  - Verwijderde routine in de rotatie: Today legt het uit en verwijst naar Plan.
  - Hevy traag of in onderhoud: duidelijke melding.
- Aanname: Hevy geeft de sets van een training in volgorde terug, ook als een oefening er twee keer in staat.
- Bekende grens: staat een oefening twee keer in een routine en deed je de eerste keer minder sets dan gepland, dan kan de tweede een set te ver kijken. Hevy zegt niet bij welke van de twee een set hoort. Opgelost op 2026-12-26 voor de nieuwste trainingen: de training zelf zegt het wel.
- Review verwerkt: na een time-out blijft Undo mogelijk, stappen worden nooit dubbel omgerekend, tijdzone vergelijkt met de server.

## 2026-12-20: Targets hit, tempo bij Goals, ochtendmelding

- Gebouwd zoals goedgekeurd in de mock-ups; zie D26. Plateau-regel verwijderd.
- Nagespeeld met een nagebootste Hevy en een nagebootste pushdienst: gehaalde en gemiste sets met eigen aanpassing, extra set, lichaamsgewicht met en zonder gewicht, kg en lb; melding op een trainingsdag, rustdag, te vroeg, te laat, uit, Hevy weg en terug, toestel weg, vier aanroepen tegelijk; de schakelaar in Settings van aan tot uit.
- Niet te testen zonder toestel: of de melding echt op een iPhone verschijnt. Daarvoor staat "Send a test" in Settings.

## 2026-12-21: Wensen na de eerste week gebruik (D30)

Gebouwd: een mindere sessie telt niet meer als niveau, records eerst op Today, Train anyway, vaste dagen, eigen notitiestijl, inklapbare Settings, melding na de training. Migratie `0011`.

CHECK:
- Unittests voor elke nieuwe regel. Nagespeeld tegen een nagebouwde Hevy met verzonnen accounts: training loggen, melding ontvangen en ontcijferen, rustdag, slechte nacht op een extra trainingsdag, vaste dagen wisselen en verplaatsen, stijlen schrijven, vervangen en terugzetten.
- Schermen nagekeken op 390 x 844, licht en donker, en op 320 breed.
- Fout gevonden en opgelost: een pop-up binnen een lijst kreeg de positie van een rij en was niet aan te tikken.
- Niet te testen vanaf hier: de melding op een echte iPhone.
- Uitslag: Vitest 423/423, Playwright 48/48, nagebouwde Hevy 103/103 en 88/88.
- Aparte review: 5 punten. Opgelost: een stijl met alleen `{goal}` kan niet (anders verdwijnt een eigen regel als "10 reps"), oude regels worden aan hun volledige vorm herkend, HIT onthoudt meer stijlen, strengere controle op de link in een melding. Niet gedaan: twee tikken tegelijk op verschillende trainingen bij Train anyway; de laatste wint, er gaat niets verloren.

## 2026-12-23: Melding en Plan korter (D31)

- Melding na de training: PR's als titel, targets eronder. Bevestigd: ze komt aan op een echte iPhone.
- Plan toont de training van vandaag niet meer, alleen een link naar Today als je op vandaag tikt.
- Soft glass gebouwd als stijl bij Appearance (D32), na drie mock-ups.
- CHECK: Vitest 423/423, Playwright 48/48, nagebouwde Hevy 105/105 en 88/88. Aparte review: geen fouten.
- CHECK Soft glass: 40 controles op alle schermen, licht en donker, ook 320 breed en met pop-ups. De gewone look is op de screenshots gelijk gebleven, op de extra tekst in Settings na. Vitest 424/424, Playwright 50/50, nagebouwde Hevy 105/105 en 88/88. Review: inhoud liep zichtbaar door achter knoppen onderaan, opgelost. Niet te testen vanaf hier: Safari op een echte iPhone.

## 2026-12-23: Soft glass standaard, eigen rep range, trainingsdoel weg (D33)

- Gebouwd zoals gevraagd. Migratie `0012`. Alle screenshots opnieuw gemaakt in Soft glass, nu allemaal met verzonnen accounts.
- CHECK: Vitest 425/425, Playwright 60/60 (per stijl en thema dezelfde volle kleur bovenaan), eigen rep range 78/78, Soft glass 40/40, nagebouwde Hevy 105/105 en 88/88.
- Aparte review: een mislukte opslag bleef als bewaard staan, en Settings viel om als het aantal eigen ranges niet laadde. Beide opgelost.
- Niet te testen vanaf hier: de kleur van de statusbalk op een echte iPhone.
- Daarna: zoekveld en spiergroepen op Rep ranges. CHECK: Vitest 426/426, Playwright 60/60, rep ranges 100/100, nagebouwde Hevy 105/105 en 88/88. Review: geen fouten.

## 2026-12-24: Ease back in, weekoverzicht, delen (D34)

- Gebouwd zonder wijziging aan de database.
- CHECK: Vitest 448/448, Playwright 60/60, nieuwe schermen op nagebouwde Hevy 31/31 (ook 320 breed, licht en donker), oude suites 105/105, 88/88, 100/100 en 40/40.
- Gevonden en opgelost: het deelvenster bleef in Soft glass binnen de kaart; een pauze werd niet gezien bij een nieuwe routine; aparte review: zelf lichter gaan zonder pauze telde als een pauze.
- Niet te testen vanaf hier: het deelmenu op een echte iPhone.

## 2026-12-26: Drie Android-fouten, en dubbele oefening per plek (D35)

- Terugknop: met een sheet open verliet terug de hele pagina. Nu sluit alleen de sheet. Sluiten op een andere manier laat geen extra stap achter, en een link of navigatie vanuit een sheet werkt.
- Melding: eigen badge `/badge-96` (wit, doorzichtige achtergrond en ringen). Het icoon blijft `/icon-192`.
- Tekst bij het inloggen: "on this phone" in plaats van "on this iPhone".
- Dubbele oefening in een routine: de sets komen nu per plek uit de training zelf.
- CHECK: Vitest 450/450, Playwright 110 geslaagd en 25 bewust overgeslagen (Android-tests op iPhone en omgekeerd), typecheck, lint en build groen. De terugknoptests faalden eerst. Ook geslaagd op een productiebuild en op nagebouwde Hevy (Goals, Share, Today, Settings, Train anyway).
- Gevonden en opgelost: Chrome geeft `popstate` eerst aan de router, die dan een lopende navigatie liet vallen; aparte review: herladen met een sheet open brak later teruggaan.
- Alleen getest in Chromium met de maten van een Pixel 7, niet op een echt Android-toestel.

## 2026-12-27: Tab Muscles (D36)

- Nieuwe tab tussen Progress en Goals: lichaam met 16 spieren, legenda, sheet per spier, uitleg met bronnen, "Not counted". Migratie `0013` staat op de database.
- Vooraf gecontroleerd: opgeslagen sets tonen wat een warm-up is.
- CHECK: Vitest 467/467, Playwright 122 geslaagd en 25 bewust overgeslagen, typecheck, lint en build groen. Nagebouwde Hevy 40/40 (320 en 390 breed, licht en donker, Classic en Soft glass, met open sheet) en weekoverzicht 31/31.
- Aanvullen van bestaande oefeningen getest: 4 aanvragen voor een account met 238 oefeningen, daarna geen meer. Bij een bezette Hevy blijft het scherm werken en volgt er geen directe herhaling.
- Gevonden en opgelost: na sluiten met het toetsenbord ging de focus niet terug naar de spier, en met een schermlezer was de sheet niet te sluiten. Aparte review: bij het aanvullen hield een mislukte oefening alle andere tegen, en na een 429 liepen andere aanvragen nog door.
- Ook opgelost: in Classic donker hadden de vlakken in elke sheet dezelfde kleur als de sheet zelf (I17), en "Fresh from" was geen heel uur in tijdzones met een half uur verschil.

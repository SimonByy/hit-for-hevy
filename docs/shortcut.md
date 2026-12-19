# iPhone-Opdracht "HIT Health" bouwen en delen

Deze Opdracht leest de slaap van afgelopen nacht, je HRV van vannacht en je recentste rusthartslag uit Apple Gezondheid, en stuurt ze naar `https://hit-for-hevy.vercel.app/api/health`. Je bouwt hem één keer, deelt hem als iCloud-link, en die link komt in de app achter de knop **Install Shortcut**.

> Werkt een filter als **is between** of **is in the last** anders op je iPhone, kies dan de optie die "na/tussen" betekent; het doel staat er telkens bij.
>
> **Let op met de namen.** De Engelse actienamen hieronder zijn gecontroleerd waar dat kon (bron: Apple Support en Matthew Cassinelli's actiegids). Staat je iPhone in het Nederlands, dan heten ze anders; de Nederlandse naam tussen haakjes is een richtlijn. Zoek in de actielijst op het Engelse of Nederlandse woord ("Health", "Gezondheid", "URL").

## Vooraf

1. **Instellingen → Opdrachten → Geavanceerd**: zet **Sta delen van grote hoeveelheden data toe** aan als iOS erom vraagt, en zorg dat **iCloud-synchronisatie** aanstaat (nodig voor een iCloud-link).
2. Je persoonlijke token: in de app **Settings → Apple Health → Connect Apple Health**, toestemming geven, dan **Copy token**. Die heb je bij stap 1 nodig om te testen.

## De acties, in volgorde

Maak een nieuwe Opdracht met de naam **HIT Health**.

### A. Token

1. **Text** (Tekst): plak je token.
2. **Set Variable** (Stel variabele in): naam `Token`, invoer = de Text hierboven.

### B. Slaap van afgelopen nacht

3. **Find Health Samples** (Zoek gezondheidswaarden), "waarbij **alle** van de volgende kenmerken waar zijn":
   - **Type** is **Slaap** (Sleep Analysis)
   - **Begindatum** (Start Date) **ligt in laatste 2 dagen** (is in the last 2 days). Begindatum is op sommige iPhones verplicht.
   - Verder **geen** filters, ook geen Waarde-filter. Sorteer op **Einddatum**, **Nieuwste eerst**, Limiet uit.
   - Waarom niet "Einddatum is vandaag": daarmee vond de Opdracht de slaap van een Garmin niet (getest 2026-12-18). Komt er een vorige nacht mee, dan telt de server alleen de laatste nacht (segmenten die eindigen binnen 18 uur voor het laatste einde).
   - Waarom geen Waarde-filter: op sommige iPhones is dat een vrij tekstveld. De server gooit "In bed" en "Wakker"/"Awake" er zelf uit en telt overlappende bronnen maar één keer.
4. **Repeat with Each** (Herhaal met elk) item in **Gezondheidswaarden**:
   5. **Get Details of Health Sample** (Haal details van gezondheidswaarde op): **Begindatum**.
   6. **Format Date** (Formatteer datum): **ISO 8601**, met tijd.
   7. **Get Details of Health Sample**: **Einddatum** (van *Herhaal-item*).
   8. **Format Date**: **ISO 8601**, met tijd.
   9. **Get Details of Health Sample**: **Waarde** (van *Herhaal-item*).
   10. **Text**: `{"start":"` *Geformatteerde datum (5-6)* `","end":"` *Geformatteerde datum (7-8)* `","value":"` *Waarde (9)* `"}`
   - Einde Herhaal.
11. **Combine Text** (Combineer tekst): *Herhaal-resultaten*, scheidingsteken **Aangepast** `,`
12. **Text**: `[` *Gecombineerde tekst* `]`
13. **Set Variable**: `Sleep`, invoer = deze Text.

### C. HRV van vannacht

14. **Date** (Datum): **Current Date**.
15. **Adjust Date** (Pas datum aan): **Subtract** **12 hours** van *Date*. Set Variable `NightStart`.
16. **Find Health Samples**: Type **Heart Rate Variability** (Hartslagvariabiliteit), filter **Start Date** **is between** `NightStart` **and** *Current Date*. (Zo telt een meting van gisteravond 23:00 mee, en een middagmeting van gisteren niet.)
17. **Calculate Statistics** (Bereken statistieken): **Average** (Gemiddelde) van *Health Samples*.
18. **Round Number** (Rond getal af): op **Ones** (eenheden).
19. **Set Variable**: `HRV`.

### D. Recentste rusthartslag (van de laatste 24 uur)

20. **Find Health Samples**: Type **Resting Heart Rate** (Hartslag in rust), filter **Begindatum ligt in laatste 2 dagen**, **Sorteer op Begindatum**, **Nieuwste eerst**, **Limiet** aan, **1**. (Werkt met Garmin, getest 2026-12-18.)
21. **Get Details of Health Sample**: **Value**.
22. **Round Number**: **Ones**.
23. **Set Variable**: `RestingHR`.

### E. Datum en versturen

24. **Format Date**: *Current Date* (stap 14), **Custom**, formaat `yyyy-MM-dd`.
25. **Get Contents of URL** (Haal inhoud van URL op):
    - URL: `https://hit-for-hevy.vercel.app/api/health`
    - Method: **POST**
    - **Headers**: `Authorization` = `Bearer ` + variabele **Token** (let op de spatie na Bearer)
    - **Request Body**: **JSON**, velden (alle type **Text**):
      - `date` = *Formatted Date* (stap 24)
      - `source` = `apple_shortcut`
      - `sleep_segments` = variabele **Sleep**
      - `hrv_ms` = variabele **HRV**
      - `resting_hr` = variabele **RestingHR**
    - Ontbreekt een waarde (geen horloge, geen HRV), dan is het veld leeg: dat is goed, de server telt het dan niet.
26. **Show Notification** (Toon melding): `HIT: health data sent`.

### F. Importvraag voor de token (zodat anderen hun eigen token invullen)

27. Tik bovenaan op de naam → **Details** (of het **ⓘ**-icoon) → **Setup** / **Configuratie** → **Add Import Question** (Voeg importvraag toe).
28. Kies het veld van actie **1 (Text)**. Vraag: `Paste your HIT token (Settings → Apple Health → Copy token)`. Standaardwaarde: leeg.

Bij delen wordt de inhoud van dat veld gewist en gevraagd bij installeren: je eigen token gaat dus niet mee.

## Testen

2. Tik op de Opdracht. iOS vraagt toegang tot Gezondheid (sta Slaap, Hartslagvariabiliteit en Hartslag in rust toe) en of hij `hit-for-hevy.vercel.app` mag bereiken: **Sta altijd toe**.
3. In de app: **Settings → Apple Health** toont **Last received: today HH:MM** en wat er binnenkwam.

## Automatisch, zonder handmatig te runnen

Apple laat geen enkele app of website zelf een automatisering aanmaken of meesturen met een Opdracht. Je stelt ze dus één keer in; daarna draait alles vanzelf, ook als de app dicht is.

**Opdrachten → Automatisering → + → Persoonlijk:**
1. **Slaap → Wakker worden** (Sleep › Waking Up), werkt als je een slaapschema hebt. Kies **HIT Health**, **Voer direct uit**, zet **Meld bij uitvoeren** uit.
2. Tweede vangnet: **Tijdstip → 10:00, dagelijks**, HIT Health, Voer direct uit. Een horloge synchroniseert slaap soms pas later; dezelfde dag opnieuw sturen werkt de nacht gewoon bij (server vult per veld aan).
3. Geen slaapschema? Gebruik **Wekker → Wordt gestopt** in plaats van Wakker worden.

Er bestaat geen trigger "wanneer Gezondheid nieuwe slaapdata heeft". Volledig op de achtergrond zonder trigger kan alleen met een echte iPhone-app (zie Life Dashboard Companion onder Advanced in de app).

## Delen als iCloud-link

2. Houd de Opdracht ingedrukt → **Deel** → **Kopieer iCloud-link**.
3. Stuur mij die link (`https://www.icloud.com/shortcuts/...`). Ik zet hem in Vercel als `NEXT_PUBLIC_SHORTCUT_URL`; dan toont de app **Install Shortcut**.
4. Wijzig je de Opdracht later, deel opnieuw: een iCloud-link is een momentopname.

## Wat de server ontvangt

```json
{ "date": "2026-12-17", "source": "apple_shortcut",
  "sleep_segments": "[{\"start\":\"2026-12-16T23:41:00+01:00\",\"end\":\"2026-12-17T03:12:00+01:00\"}, …]",
  "hrv_ms": "58", "resting_hr": "52" }
```

De server accepteert ook het formaat uit de opdracht (`sleep_minutes`, getallen) en lege velden. Hij berekent `sleep_minutes` uit de unie van de slaapblokken en bewaart alleen `date`, `source`, `sleep_minutes`, `hrv_ms` en `resting_hr` (max. 60 dagen).

## Sneller: Apple Intelligence (iOS 27, Engels)

Sinds iOS 27 kan je in Opdrachten een Opdracht beschrijven in gewone taal (volgens Apple eerst alleen in het Engels). De app heeft onder **Build the Shortcut yourself** een knop **Copy prompt** met een beschrijving van alle stappen. Plak die in Opdrachten bij het beschrijven van een nieuwe Opdracht, vergelijk het resultaat met de afbeelding (`public/shortcut-preview.png`, ook in de app) en vervang `PASTE_YOUR_TOKEN` door je token. Het resultaat van Apple Intelligence kan afwijken: controleer vooral de filters bij slaap en de URL-actie.

De afbeelding wordt gemaakt met `node scripts/shortcut-preview.mjs`. Het is een tekening, geen schermafbeelding; vervang hem gerust door een echte screenshot zodra de Opdracht gebouwd is.

## Huidige gedeelde versie

`https://www.icloud.com/shortcuts/77558a61d16f4f058d6edfdba38b41ae` (2026-12-19): 34 acties, sleutel uit de invoer van HIT, geen bestanden (D20). Nagekeken: geen sleutel in het bestand. Vorige versie `3c300f2d…` gebruikte nog `hit_token.txt` en werkt niet op elke iPhone.

## Versie zonder bestanden (D20, 2026-12-19)

Vertrek van de huidige gedeelde versie en:

1. Verwijder alles boven de eerste **Datum**-actie (zoek `^hit_`, Als, `hit_token.txt`, Stop).
2. Houd **Datum** en **Formatteer datum** (`yyyy-MM-dd`). Verwijder daarna `hit_sent.txt` openen, Haal tekst op, en de Als/Stop/Einde als eronder.
3. In **Haal inhoud van URL op**, header `Authorization`: `Bearer ` + **Opdrachtinvoer** (in plaats van "Als resultaat").
4. Verwijder alles onder **Haal inhoud van URL op**.

Controle: nergens in de Opdracht staat nog `hit_token.txt` of `hit_sent.txt`. Start hem altijd vanuit HIT: zonder invoer is er geen sleutel.

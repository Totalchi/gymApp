# 🏋️ GymApp

Bouw eenvoudig wekelijkse trainingsschema's met **push / pull / legs / full-body**
dagen, kies oefeningen uit een bibliotheek van ~870 oefeningen **met afbeeldingen**,
vul **sets, reps en gewicht** in en geef eventueel je **RIR (Reps In Reserve)** aan. Je login onthoudt al je schema's.

Gebouwd met **Next.js (App Router) + Supabase + Tailwind CSS**, klaar om live te
gaan op **Vercel**.

## Functies

- 🔐 **Login & registratie** (Supabase Auth) — je schema's worden per gebruiker bewaard
- 📅 **Schema-builder** — voeg dagen toe met type (push/pull/legs/upper/lower/full body/cardio/rust)
- 🔀 **Drag & drop** — sleep dagen en oefeningen in de gewenste volgorde (werkt ook op touch)
- 💪 **Oefeningen-bibliotheek** met foto's, spiergroepen, materiaal en uitleg
- ➕ **Eigen oefeningen** maken met foto-upload (Supabase Storage)
- 🔢 **Sets, reps & gewicht** per oefening
- 🧮 **Automatische RIR-berekening** op basis van geschat 1RM + de RPE/RIR-tabel
- ⏱️ **Workouts loggen** — start een training vanaf een dag en log je echte sets
- 📈 **Voortgang** — geschat 1RM per oefening over tijd in grafieken + workout-geschiedenis
- 🎨 Modern, donker, mobielvriendelijk design

## RIR-berekening

Je eigen invoer, de richtwaarde uit het schema en de berekende schatting hebben elk een eigen betekenis. Alleen zelf ingevulde waarden worden bij nieuwe sets bewaard. Oude gegevens blijven intact.

De optionele schatting bij het RIR-veld gebruikt een rekenmodel
(geschat 1RM + RPE/RIR-tabel). Zie [`src/lib/rir.ts`](src/lib/rir.ts):

1. Per oefening houden we een geschat **1RM** bij (handmatig of geschat uit een set;
   dubbelklik op het 1RM-veld om te schatten uit `kg × reps`).
2. De **intensiteit** = `gewicht / 1RM` (%1RM).
3. Via de **RPE/RIR-tabel** bepalen we hoeveel reps je in totaal tot falen zou kunnen
   (reps-to-failure, RTF).
4. **RIR = RTF − uitgevoerde reps** (afgerond op halve reps, nooit negatief).

De tabel is de RPE@10-curve van de bekende Reps-In-Reserve/RPE-tabel; de berekening
is daarmee consistent. Voor zeer hoge reps buiten de tabel valt de formule terug op
Epley. De logica is volledig getest (`npm test`).

## Lokaal opstarten

### 1. Supabase-project aanmaken

1. Maak een gratis project op [supabase.com](https://supabase.com).
2. Open de **SQL Editor** en voer de migraties op volgorde uit:
   - [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) — tabellen + Row Level Security
   - [`supabase/migrations/0002_logging_and_custom.sql`](supabase/migrations/0002_logging_and_custom.sql) — eigen oefeningen, foto-upload (Storage bucket) en workout-logging
3. Ga naar **Project Settings → API** en kopieer je `Project URL`, `anon` key en
   `service_role` key.

### 2. Environment-variabelen

```bash
cp .env.example .env.local
```

Vul in `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...   # alleen voor de seed
```

### 3. Oefeningen inladen

```bash
npm install
npm run seed     # laadt ~870 oefeningen + afbeeldingen in de database
```

### 4. Starten

```bash
npm run dev      # http://localhost:3000
```

Registreer een account en bouw je eerste schema.

## Tests

```bash
npm test         # unit tests voor de RIR-berekening
```

## Live op Vercel

1. Push deze repo naar GitHub.
2. Importeer het project in [Vercel](https://vercel.com).
3. Zet bij **Environment Variables**: `NEXT_PUBLIC_SUPABASE_URL` en
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` (de service-role key is **niet** nodig in productie).
4. Voeg in Supabase je Vercel-URL toe bij **Authentication → URL Configuration**
   (Site URL + redirect URLs).
5. Deploy 🚀

## Projectstructuur

```
src/
  app/
    login/ register/        Auth-pagina's + server actions
    dashboard/              Overzicht van je schema's
    routines/[id]/          Schema-builder (drag & drop)
    exercises/              Oefeningen-bibliotheek + eigen oefeningen
    workout/[id]/           Workout loggen
    history/                Workout-geschiedenis
    progress/               Voortgangsgrafieken
  components/               UI-componenten (builder, picker, logger, charts)
  lib/
    rir.ts                  RIR-berekening (+ tests)
    types.ts                Gedeelde types
    supabase/               Supabase-clients (browser/server/middleware)
supabase/
  migrations/               Database-schema, RLS, logging + Storage
  seed/seed-exercises.mjs   Oefeningen importeren
```

## Tech & data

- **Next.js 15**, **React 19**, **TypeScript**, **Tailwind CSS v4**
- **Supabase** (Postgres + Auth + Storage)
- Oefeningen + afbeeldingen: [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (open data)

## Trainingsweergave en opslag

De pagina Vandaag toont eerst de meest recente open sessie. De trainingsweek begint op maandag en gebruikt de tijdzone Europe/Brussels. Je kunt vanuit de kalender naar een afgeronde sessie of naar het geplande schema. Op mobiel staan voortgang en historie in de onderste balk. De feed en coaching staan onder Meer.

De klok begint zodra de sessie wordt gemaakt. Bij het afronden kun je de duur corrigeren. Alleen aangevinkte sets met minstens één herhaling worden definitief bewaard. Een leeg gewicht kan voor lichaamsgewicht. Volume telt ook opwarmsets en telt bij eenzijdige oefeningen beide kanten. Schattingen van 1RM gebruiken alleen werksets met gewicht. De eenheid volgt de ingestelde voorkeur. Gewichten zijn opgeslagen in kg. Bij een wissel naar lb verandert de weergave en blijft de opgeslagen waarde intact.

### Een set invoeren

In de schemabouwer kun je bij het kiezen van oefeningen meteen de combinatie sets × herhalingen kiezen. Standaard blijft dit 3×10. Pas de combinatie of het bereik achteraf per oefening aan en kies Opslaan. Onder Rust, RIR en meer staan ook de notities en opties voor supersets en opwarming.

In een vrije training opent de gekozen oefening meteen. Vink Meerdere oefeningen kiezen aan om de lijst open te houden. De eerste lege set kan de vorige werkset overnemen zolang je nog niets hebt ingevuld. De plus- en minknoppen veranderen het gewicht en het aantal herhalingen. Tik op het getal om te typen of op ± om de gewichtsstap op dit toestel te wijzigen. Gewicht en RIR zijn optioneel.

Set toevoegen maakt een bewerkbare, onafgevinkte set. Nog eens loggen verschijnt zodra alle sets van de oefening zijn aangevinkt en de laatste een gewone werkset is. Deze knop registreert meteen nog een set met dezelfde herhalingen en hetzelfde gewicht, zonder RIR over te nemen. Je kunt dit direct ongedaan maken. Tik op een bestaande rij om die te bewerken.

### Tijdens de training

- In de bibliotheek en bij het toevoegen van een oefening kun je met de ster favorieten bewaren. Recent toont tot twintig oefeningen uit voltooide sessies met aangevinkte sets.
- Bij een superset begint de rust na de laatste oefening van de ronde. Je kunt automatisch doorscrollen uitschakelen en via Naar oefening zelf kiezen.
- Tik op het gewicht van een open set en open de schijvencalculator. Kies de stang en de beschikbare maten. Kies per maat hoeveel paren je hebt. De voorkeuren blijven per locatie, account en eenheid op dit toestel bewaard.
- Scherm aanhouden geldt voor de open sessie zolang de browser dit ondersteunt en het toestel toestemming geeft.

### Database bijwerken

Pas na migratie 0026 ook [0027_workout_save.sql](supabase/migrations/0027_workout_save.sql) toe voor opslag in één transactie. De functie controleert de eigenaar, vergrendelt de sessie en voorkomt dat een late automatische opslag een afgeronde sessie overschrijft. De migratie past de volumeberekening aan zonder historische rijen te verwijderen.

Pas daarna [0028_exercise_favorites.sql](supabase/migrations/0028_exercise_favorites.sql) toe voor de persoonlijke favorieten en recente oefeningen.

Op een installatie met 0026 gebruikt de app bij een ontbrekende functie de bestaande tabellen. Dan zijn de afzonderlijke schrijfacties niet atomair en kunnen oude onafgevinkte sets in de database-totalen blijven meetellen. Bewerk een sessie op één toestel tegelijk. Een lokaal concept hoort bij de browser waarin je het invulde. Voor het openen en definitief opslaan van een training is een verbinding nodig.

### Spierkaart, coach en kracht

Open **Voortgang** of kies de snelkoppelingen op het dashboard. De spierkaart op het dashboard opent met de laatste zeven kalenderdagen. Onder Voortgang toont de kaart standaard dertig dagen. Een tik op een spier toont de hoofdspier, het aantal werksets, de trainingsdagen en de oefeningen. Je kunt ook zonder training per spier in de bibliotheek zoeken. Eén set kan in meerdere spiergroepen voorkomen. Sets zonder bekende hoofdspier tellen wel mee in het totaal.

De coach vergelijkt per oefening het hoogste aantal herhalingen op het zwaarste gewicht per sessie. Drie gelijke topsets worden apart getoond. Dat zegt op zichzelf niets over herstel of stagnatie. De persoonlijke referentie gebruikt een lokaal k-nearest-neighbours-model. Het vergelijkt de laatste sessie met drie tot vijf eerdere sessies van dezelfde oefening binnen de geselecteerde periode en maximaal 90 dagen terug. De afstand gebruikt het relatieve gewichtsverschil gedeeld door 5% en het verschil in aantal sets op dat gewicht. Beide waarden mogen hoogstens één bedragen. De uitkomst is het gemiddelde aantal herhalingen in de dichtstbijzijnde sessies. Bij te weinig gegevens of zonder gewicht verschijnt geen schatting. De onderliggende trainingen zijn uitklapbaar. Deze vergelijking gebruikt geen externe AI-dienst.

Kracht toont het beste geschatte 1RM per dag. Alle drie de weergaven gebruiken enkel je eigen aangevinkte werksets uit afgeronde trainingen. De dagen volgen de tijdzone Europe/Brussels.

### Controle voor een release

1. Draai `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` en `npm run build`.
2. Open een training met meerdere oefeningen. Pas de eerste set aan, vink die af en herlaad de pagina. Controleer de set en de resterende rusttijd.
3. Probeer op een testaccount op te slaan met een onderbroken verbinding. Herstel de verbinding, probeer opnieuw en controleer dat alleen de aangevinkte sets in het overzicht staan.
4. Bewerk een afgewerkte training via Historie. Controleer dat de oorspronkelijke duur behouden blijft en dat een tweede account met toegang tot de feed eigen statistieken houdt.

### Eenheden, schema’s en privéfoto’s

Pas na 0029 de migraties in [supabase/migrations](supabase/migrations) op volgorde toe vóór publicatie.

- 0030 bewaart de invoereenheid van nieuwe gewichten. Bij de eerste wissel naar lb vraagt de app te bevestigen dat oude gegevens zonder eenheid in kg zijn ingevoerd. Annuleer bij gemengde of onbekende eenheden. Er is geen automatische correctie van verkeerd ingevoerde oude getallen. CSV en de gedeelde overzichten voor coaches gebruiken kg.
- 0031 ondersteunt doelen, schema’s uit afgeronde trainingen en de keuze tussen weekplanning en rotatie. De volgorde van dagen en oefeningen wordt per lijst in één transactie opgeslagen.
- 0032 gebruikt een nieuwe privébucket. De migratie stopt bij oude bestanden of openbare fotoverwijzingen. Migreer die eerst via de Storage API en controleer de verwijzingen. Voor een nieuwe foto maakt de browser een jpg-kopie van maximaal 2048 pixels aan de langste zijde. Alleen die kopie wordt verstuurd. De browser moet het gekozen beeldformaat kunnen openen. Nieuwe foto’s worden via een aangemelde aanvraag opgehaald. Een coach heeft een actieve relatie en toestemming per foto nodig.

### Weekplanning en trainingsvergelijking

Pas na 0032 ook [0033_routine_calendar.sql](supabase/migrations/0033_routine_calendar.sql) toe. Alleen de eigenaar van een schema kan de datumwijzigingen zien en aanpassen. Elke opslag controleert de huidige versie en berekent de getoonde wijzigingen opnieuw. Een verouderd voorbeeld vereist herladen.

### Meetwijze per set

Voer [0034_set_measurements.sql](supabase/migrations/0034_set_measurements.sql) na 0033 uit vóór je deze appversie uitrolt. De migratie voegt de meetwijze, seconden, meters en linker- en rechterherhalingen toe aan workout_sets en past de opslag en drie volumeoverzichten aan. Bestaande sets en oude offline inzendingen krijgen de standaardmeetwijze. Bewerk trainingen met andere meetwijzen alleen met de bijgewerkte app.

De invoer toont het volume in de gekozen eenheid. Per hand telt het gewicht van twee dumbbells. Bij afzonderlijke kanten telt het gewicht per kant maal de som van beide aantallen. Hulpgewicht, tijd en afstand dragen geen gewicht bij. Bij extra gewicht telt enkel de extra belasting. De CSV bevat de oorspronkelijke invoereenheid en zes extra kolommen voor de meetwijze, tijd, afstand, beide kanten en het volume in kg.

De standaardweergave voor kracht, geschatte 1RM en schemadoelen gebruikt ‘Gewicht en reps’. De oefeningspagina vergelijkt de andere meetwijzen afzonderlijk. De eerste meting is een uitgangspunt. Kies **Herhaal** in de geschiedenis om een volledige training met de verschillende meetwijzen opnieuw te starten. Offline zijn de laatste 30 gedownloade trainingen en de lokale wachtrij de bron voor eerdere sets.

- Open **Vandaag → Plannen en vergelijken**. De week begint op maandag volgens de tijd in Brussel. Een vaste training telt als uitgevoerd bij dezelfde trainingsdag op dezelfde datum. Vrije trainingen en rotaties tellen mee voor het totaal.
- De planner stelt een vrije datum voor. Je kiest één sessie of ook de latere open trainingen van dat schema in dezelfde week. Het gaat om gemiste momenten van de afgelopen zeven dagen en komende trainingen tot dertien dagen vooruit. Schuif tot veertien dagen na de oorspronkelijke datum. Er wordt niets automatisch verplaatst. De laatste wijziging per schema is terug te draaien zolang geen betrokken training is gestart of voltooid en er geen datumconflict is.
- Wijzigingen vragen verbinding. Synchroniseer eerst je trainingen. De offline lijst bevat de onderliggende trainingsdagen. Bij het wijzigen van vaste weekdagen kunnen eerdere uitzonderingen buiten de huidige planning vallen.
- Vergelijk 7 of 28 dagen tot en met vandaag met de voorgaande periode. Alleen uitgevoerde werksets tellen. Het gemiddelde gewicht is het werkvolume gedeeld door de herhalingen met positief gewicht. Bij eenzijdige oefeningen tellen beide kanten. Extra reps worden alleen vergeleken voor dezelfde oefening, hetzelfde opgeslagen gewicht en dezelfde instelling voor eenzijdige uitvoering.
- Bij **Gebruik mijn stang en schijven** wordt elk opwarmgewicht naar beneden afgerond op de beschikbare paren. Een percentage onder het stanggewicht valt weg. De limieten blijven lokaal per account, locatie en eenheid. Na de laatste gewone set kun je hetzelfde gewicht met één herhaling meer of minder direct loggen.
- Via **Meer → Menu aanpassen** kun je snelkoppelingen op dit toestel per account vastzetten en verbergen. **Herstel standaard** zet het menu terug.

### Persoonlijke planning

Pas [0035_training_programs.sql](supabase/migrations/0035_training_programs.sql) toe na 0034 en vóór de nieuwe appversie. De migratie voegt twee tabellen met eigenaarscontrole toe voor weekdoelen en de doelen bij aanvang van een training. Een nieuw schema, de eerste sets van een geplande training en het opslaan van een offline training met doelen hebben elk een eigen transactie. Bestaande trainingen blijven ongewijzigd.

- Via [Snelle start](https://gymtotalchi.vercel.app/start) kun je een nieuw schema samenstellen. De tijdsduur is een schatting. De gebruiker kiest zelf het gewicht.
- Weekdoelen zijn gekoppeld aan de oefeningsrij en de oefening binnen die rij. Een programma loopt vanaf de gekozen maandag volgens de kalender van Brussel. Buiten die periode geldt het basisschema. Een specifiek weekgewicht heeft voorrang bij gewone sets. Voor andere meetwijzen behoudt de app hun eigen waarden.
- De offline download bevat het volledige programma. Het startmoment bepaalt de week, ook als synchronisatie later gebeurt. Bij het afronden van een training uit een schema kun je doelwaarden voor volgende trainingen afzonderlijk selecteren. Dit geldt alleen voor nieuwe trainingen waarvoor doelen zijn bewaard. Een vrije of herhaalde training wijzigt het basisschema niet.
- Controleer de databasefuncties in een lege lokale testdatabase met `npm install --no-save --package-lock=false @electric-sql/pglite@0.6.3` en `node tests/database/programs.mjs`. Het script maakt zelf een tijdelijke database met testgegevens.

### Offline trainen

Pas na 0028 ook [0029_offline_training.sql](supabase/migrations/0029_offline_training.sql) toe vóór het publiceren van deze versie. De nieuwe functie gebruikt de bestaande opslagfunctie en bewaart de ontvangstbevestiging in dezelfde transactie. Een herhaalde verzending met dezelfde bevestiging maakt geen nieuwe sessie aan. Bij een afwijkende bevestiging blijft de lokale kopie beschikbaar.

Vernieuw na een wijziging van de gewichtseenheid ook de offline gegevens op elk toestel. De wachtrij bewaart de gewichten in kg. Open **Vandaag** met internet op het toestel waarop je gaat trainen. Wacht tot **Klaar voor offline trainen** verschijnt. Hier kun je ook handmatig vernieuwen. Gebruik op iOS de geïnstalleerde webapp als je daarin wilt trainen. Een apart browservenster kan andere opslag gebruiken.

- Je kunt een vrije training of een opgeslagen trainingsdag starten. Oefeningsnamen, tekstinstructies, favorieten, schema's en de laatste werksets uit maximaal 30 recente trainingen staan lokaal. Foto's en het wijzigen van schema's vereisen internet.
- De app bewaart lopende sets en timers op je toestel. Afgeronde trainingen gaan naar IndexedDB. De app probeert de verzending opnieuw bij het openen, bij het hervatten, wanneer de verbinding terugkomt en elke 30 seconden zolang de app zichtbaar is. Waar beschikbaar gebruikt de browser ook Background Sync.
- Open de app opnieuw met hetzelfde account als je toestel de app heeft afgesloten. Wis geen websitegegevens zolang trainingen nog niet gesynchroniseerd zijn. Lokale opslag blijft op dit apparaat staan en is bedoeld voor een persoonlijk toestel.
- De service worker bewaart alleen de openbare trainingspagina en statische bestanden in Cache Storage. De server controleert de ingelogde gebruiker bij iedere upload. Automatisch opgeslagen concepten kunnen een afgeronde sessie niet opnieuw openen.

- Open bij een wachtende training **Bekijk sets of maak een back-up**. Bewaar de JSON privé en kies **Back-up terugzetten** op het toestel met hetzelfde account. Een kopie bevat alleen deze training.
- **Account en toestelopslag** toont een gedeeltelijk accountkenmerk en, indien beschikbaar, een schatting van het opslaggebruik van deze website. De optie om de lokale download te wissen verwijdert alleen de kopie van oefeningen, schema’s en recente sets voor dit account. De app downloadt ze bij een volgend online bezoek opnieuw. Bij open of wachtende trainingen is deze actie geblokkeerd. Controleer de wachtrij vóór een toestelwissel.
- Controleer de [voortgang van alle 61 verbeterpunten](ROADMAP.md) voor de overige functies en beperkingen.

### Mobiele controles met testgegevens

Gebruik een apart werkexemplaar met een lokale testserver. Gebruik de volgende instellingen ook bij het bouwen omdat Next.js de publieke URL in de browsercode opneemt.

```bash
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55321
export NEXT_PUBLIC_SUPABASE_ANON_KEY=local-test-only
npm ci
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
npm run build
bash tests/browser/check.sh
```

De test start en stopt de lokale servers zelf. Ze controleert onder meer twee offline trainingen, heropenen, back-up, accountwisseling, dubbele verzending en behoud van sets na een oefenwissel. Gebruik een nieuwe productiebuild met de juiste omgevingsvariabelen voor publicatie.

## Oefeningenbibliotheek en trainingsstatistieken

Voer [0036_exercise_library.sql](supabase/migrations/0036_exercise_library.sql) uit na 0035 en vóór deze appversie. De migratie voegt een privézoeknaam per gebruiker en oefening toe en een statistiekfunctie die met de rechten van de aanvrager werkt. Ze verandert geen bestaande sets. De databasetest in `tests/database/library.mjs` gebruikt PGlite met twee fictieve accounts en een anonieme rol.

Een zoeknaam bewaar of wis je online bij **Oefeningen**. Na het opslaan wordt de lokale trainingskopie vernieuwd. Op een ander toestel vernieuw je **Offline trainen** om de laatste namen meteen over te nemen. De zoeknaam blijft buiten gedeelde schema’s en trainingsnamen. De Nederlandse uitleg voor 33 oefeningen staat in `src/lib/exerciseGuide.ts`. De oorspronkelijke instructies blijven beschikbaar.

Via **Offline trainen** download je de beschikbare foto's van alle gedownloade schema’s apart. De app haalt alleen openbare catalogusfoto’s op, zonder accountgegevens. De download gaat naar IndexedDB per account en vervangt de vorige fotocollectie alleen als alle bestanden leesbaar zijn. Gedeelde afbeeldingsadressen tellen één keer. Na een schemawijziging kun je de foto’s bijwerken. **Alleen foto’s wissen** laat open en wachtende trainingen intact. Ook de volledige lokale download wissen verwijdert deze foto’s. Na het wissen van browsergegevens moet je opnieuw downloaden.

De groottes in `src/lib/photoSizes.json` zijn afkomstig uit de bestandslijst van [Free Exercise DB](https://github.com/yuhonas/free-exercise-db). Bewaar bij een catalogusupdate de recursieve GitHub-bestandslijst als JSON en voer `node supabase/seed/photo-sizes.mjs pad-naar-lijst.json` uit. De app toont vóór de download een schatting en achteraf de werkelijke bestandsgrootte.

**Statistieken** toont afgeronde eigen trainingen in de gekozen periode. Het overzicht en de vijf meest getrainde oefeningen sluiten opwarmsets uit. De kalender en de weekgrafieken behouden hun vaste tijdvenster. De spiergroepgrafiek volgt de gekozen periode. Een dag met alleen onbelaste of getimede sets telt mee als trainingsdag.

## Prestaties vergelijken, CSV en persoonlijke back-ups

Voer [0037_training_transfer.sql](supabase/migrations/0037_training_transfer.sql) uit na 0036 en vóór de nieuwe appversie. De migratie voegt privélabels en drie databasefuncties toe. Ze wijzigt geen bestaande trainingsrijen.

- **Voortgang → Vergelijk per locatie, toestel en uitvoering** toont alle afgeronde werksets per oefening. Een label geldt voor één oefening binnen één training. Geef de locatie en eventueel het toestel en de uitvoering op. Niet gelabelde trainingen verschijnen onder Alles. Voeg een tweede oefening bewust toe met Ook tonen. Meetwijzen en eenzijdige sets blijven gescheiden. Het verschil vergelijkt de twee laatste metingen van de selectie. Hulpgewicht gebruikt de laagste waarde, overige metingen de hoogste.
- **Instellingen → Back-up, import en herstel → CSV inlezen** verwerkt het GymApp-exportformaat en het voorbeeld met Nederlandse kolomnamen. Gebruik UTF-8, komma of puntkomma, datums als YYYY-MM-DD, kg of lb en een exacte oefennaam of bekende oefening_id. Bij een volledige export heeft het opgeslagen gewicht voorrang op het afgeronde invoergewicht. Een tijdstip vereist ISO 8601 met tijdzone. Zonder tijdstip wordt 12.00 UTC gebruikt en is één training per dag mogelijk. De import accepteert maximaal 10 MB, 50.000 rijen, 5.000 trainingen en 2.000 sets per training. De voorbeeldweergave schrijft niets. Onbekende oefeningen en ongeldige rijen blokkeren de invoer. De database controleert bij bevestiging opnieuw op dezelfde training_id, hetzelfde startmoment of, zonder tijdstip, dezelfde dag en naam. Mogelijke dubbels worden overgeslagen. Nieuwe trainingen worden samen opgeslagen en blijven ongedeeld.
- **Back-up downloaden** bewaart de online trainingsgegevens, schema’s, mappen, kalenders, weekprogramma’s, streefwaarden, notities, privélabels, favorieten, zoeknamen, eigen oefeningen, voeding, lichaamsmetingen en foto’s. Ook de taal, gewichtseenheid en voedingsdoelen zitten in het bestand. Synchroniseer eerst alle toestellen. De JSON is onversleuteld. Bewaar die op een beveiligde plek. De limieten zijn 88 MB aan originele foto's en 128 MB voor het bestand. Sociale gegevens, wachtwoorden, rechten, accountprofiel, meldingsabonnementen en lokale concepten zitten er niet in.
- **Herstellen** toont eerst de ontbrekende gegevens. Gebruik uitsluitend een vertrouwde persoonlijke back-up. Bestaande training- en schemastructuren blijven intact. Bij overdracht naar een leeg ander account worden de sleutels en de verwijzingen in weekdoelen en planningen opnieuw toegewezen. Herstelde trainingen en voortgangsfoto’s starten zonder deelrechten. Oefenfoto's behouden hun bestaande links tenzij je expliciet kiest voor opnieuw uploaden met openbare links. De profielvoorkeuren worden alleen na aanvinken aangepast. De database schrijft in één transactie. Foto’s gaan vooraf naar Storage. Bij een verbindingsonderbreking met onduidelijke opslagstatus kunnen losse bestanden achterblijven. Controleer het herstelvoorbeeld opnieuw voor een nieuwe poging.

De tests in `src/lib/transfer.test.ts` controleren de omzetting van sets, meetwijzen, CSV en verwijzingen. `tests/database/transfer.mjs` gebruikt PGlite met een geïsoleerd schema, twee fictieve eigenaars en alle 17 gegevensgroepen. De mobiele tests in `tests/browser/transfer.cjs` gebruiken een lokale testserver. Gebruik hiervoor uitsluitend de testconfiguratie van `tests/browser/check.sh`.

## Coaching en evaluaties

Voer na 0037 de [coachingmigratie](supabase/migrations/20261221193347_coaching_followup.sql) uit vóór het uitrollen van de app. De coach moet de uitnodiging sturen en de sporter moet die aanvaarden. Ook bij bestaande koppelingen staan metingen en foto's standaard uit. Activeer in **Coaching → Wat ziet …?** per coach de gewenste onderdelen. Alleen afzonderlijk gemarkeerde voortgangsfoto’s komen in aanmerking. Trainingsgegevens, trainingsnotities, doelen en het door die coach toegewezen schema zijn tijdens een actieve koppeling zichtbaar.

- Open na synchronisatie een voltooide training om online een evaluatie in te vullen. Die blijft privé totdat je een coach kiest. Delen stoppen laat je eigen evaluatie staan. Video’s deel en verwijder je apart.
- Een coach kan een vraag beantwoorden per oefening of set. Bij wijzigingen aan sets blijft de oorspronkelijke prestatie bij de reactie staan. De sporter vindt de feedback bij de training en bij de oefening in een volgende online training. Vandaag toont ongelezen feedback en maximaal 40 open schemawijzigingen tegelijk. Het schema toont de laatste 40 wijzigingen sinds de migratie.
- De videoproef ondersteunt één MP4-, MOV- of WebM-fragment tot 3 MB per sporter en oefening. De app haalt de inhoud pas bij afspelen op. Na zeven dagen blokkeert de database nieuwe uitlezing. De dagelijkse Vercel-taak voor herinneringen verwijdert verlopen rijen via `sweep_coach_clips`. Configureer daarvoor `SUPABASE_SERVICE_ROLE_KEY` en beveilig de taak met `CRON_SECRET`. Bij een nieuwe upload voor dezelfde oefening ruimt de database ook een verlopen fragment op. Een ontvanger kan eerder bekeken materiaal zelf hebben opgeslagen.
- Ontkoppelen verwijdert bijbehorende filmpjes en oefenfeedback. De evaluaties worden privé. De sporter behoudt de wijzigingshistoriek. Het huidige persoonlijke back-upformaat bevat geen coachinggegevens of evaluaties.

De mobiele test in `tests/browser/coaching.cjs` werkt met fictieve gegevens. Voer `node tests/database/coaching.mjs` uit vanuit de projectmap met `@electric-sql/pglite` beschikbaar voor de afzonderlijke rechtenproef met twee coaches. Deze tests gebruiken geen echte video’s of productieaccounts.

## Persoonlijke herinneringen en releasecontrole

Voer na coaching de [migratie voor persoonlijke herinneringen](supabase/migrations/20261222090451_personal_reminders.sql) uit. De persoonlijke taak maakt elke minuut alleen de verschuldigde meldingen aan. Een afzonderlijke taak verwijdert ieder uur verlopen videorijen en oude verzendbewijzen. Controleer beide taken in Supabase Cron. Bij een ander productiedomein moet ook de bestemming van de pushaanvraag in de database worden aangepast.

- De tijden volgen Europe/Brussels. Bij een overgeslagen uur schuift de melding één uur op, tenzij ze dan in stille uren valt. Bij de herhaalde kloktijd ontstaat maar één melding. Een offline training telt voor deze servercontrole zodra ze gesynchroniseerd is. De app verstuurt geen inhaalbericht na een gemiste minuut.
- Het oude dagprogramma draait alleen voor gebruikers zonder persoonlijke planning. Stel voor die route CRON_SECRET in. Voor webpush zijn een geldig abonnement, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_VAPID_PUBLIC_KEY en VAPID_PRIVATE_KEY nodig. Een ontbrekende push laat de melding in de app intact.
- De productiebuild controleert via de publieke GitHub-API of CI en Mobile training op main voor dezelfde commit geslaagd zijn. Bij storing of een mislukte test blijft de vorige versie actief. Controleer beide workflows en start de uitrol na herstel opnieuw. Voor een privérepository moet de statuscontrole eerst worden aangepast.
- **Snelheid en praktijktest** bewaart alleen lokale tellers. Handmatig gestarte proeven bewaren deelnemernummer, taak, voor- of nameting, aantal tikken, duur, fouten en hulpvragen. Een klik telt ook bij toetsenbordbediening. Elke herhaalde synchronisatiepoging telt apart. Er worden geen statistieken verstuurd.
- Zie ook [GymPilot](apple/README.md) en [de stand van het verbeterplan](ROADMAP.md).


## GymApp laten testen

[Deel deze testlink](https://gymtotalchi.vercel.app/test) met sporters. Open hem eerst online in een gewone browsertab. Deelnemers oefenen met voorbeeldsets, wisselen een oefening, proberen offline te hervatten en kunnen een lokaal videofragment bekijken en verwijderen. Een account is overbodig. De test bewaart de resultaten in het tabblad tot je ze wist of het tabblad sluit. Via **Deel resultaat** kan de deelnemer de metingen als tekst terugsturen. Er is geen automatische inzending. De video blijft op het toestel.

De [installatiehandleiding voor GymPilot](apple/README.md) beschrijft de aparte iPhone- en Watch-proef. Zie ook het [testplan](ROADMAP.md).

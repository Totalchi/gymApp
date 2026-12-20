# GymApp · Voortgang van het verbeterplan

**27 gebouwd · 5 gedeeltelijk · 29 open**

De nummers volgen het rapport van 20 december 2026. Gebouwd betekent dat de functie in deze versie zit. De mobiele controles gebruiken Chromium en een gesimuleerde server. Tests met sporters en fysieke Apple-toestellen staan apart.

## Zo probeer je het

1. Open [Vandaag](https://gymtotalchi.vercel.app/dashboard) online en wacht tot de offline gegevens beschikbaar zijn.
2. Start een training. Open de balk onder de oefeningsnaam voor de gewichtsstap in het advies, de vergelijking, toestelnotities en opwarming. Wijzig de stap via ± bij de set.
3. Via **Meer** pas je de signalen aan of maak je de training korter. **Focus** toont één oefening per keer.
4. Bekijk bij een onderbroken verbinding de wachtrij in [Offline trainen](https://gymtotalchi.vercel.app/offline). Een export bevat privégegevens. Bewaar het bestand zorgvuldig.
5. Open een afgeronde training om een schema te maken. Test de verplaatsknoppen en kies de dagvolgorde in het schema.
6. Stel bij [Doelen](https://gymtotalchi.vercel.app/goals) bijvoorbeeld een doel van 80 kg voor minstens 8 herhalingen in. Bekijk je metingen bij [Lichaam](https://gymtotalchi.vercel.app/body).

## Eerstvolgende technische stappen

1. Controleer grote trainingshistorieken in een aparte database en test de mobiele bediening met VoiceOver.
2. Stem de opwarming af op de schijven die op de gekozen locatie beschikbaar zijn.
3. Laat een gemiste trainingsdag verschuiven met een voorbeeld en de optie om dit terug te draaien.

## 1 · Betrouwbaarheid

| Nr. | Onderdeel | Status | Resultaat of eerstvolgende test |
|---:|---|---|---|
| 1 | Behoud afgewerkte sets bij een wissel | Gebouwd | Afgevinkte sets blijven bij de oorspronkelijke oefening. Alleen open plekken verhuizen. Nieuwe gewichten blijven leeg. |
| 2 | Maak het gewichtsadvies controleerbaar | Gebouwd | Gelijke werksets en topsets hebben elk hun eigen regel. Open het advies voor de uitleg en de vorige werksets. |
| 3 | Gebruik de echte gewichtsstap | Gebouwd | Het advies volgt de stap van de oefening, ook bij 1,25. Per account en eenheid op het toestel bewaard. |
| 4 | Bewaar de eenheid bij elk gewicht | Gebouwd | Gewichten blijven in kg opgeslagen. Nieuwe invoer bewaart de gekozen eenheid. Bij de eerste wissel naar lb bevestig je dat oudere waarden in kg staan. |
| 5 | Controleer of de hele geschiedenis meetelt | Gedeeltelijk | Export, doelen, records en historiek laden in delen. De paginering is getest met 2.501 rijen. Controleer ook een record op de laatste rij bij doelen en meldingen op de echte database. |
| 6 | Benoem werkvolume en totaalvolume apart | Gedeeltelijk | Werkvolume en totaalvolume staan naast elkaar bij afronden, in het resultaat en in de historiek. Controleer de overige statistieken en de feed nog op dezelfde terminologie. |
| 7 | Gebruik dezelfde kalenderdag in elk scherm | Gebouwd | Historiek, CSV, voeding en de datum bij lichaamsmetingen gebruiken Europe/Brussels. Middernacht getest in zomer en winter. |
| 8 | Meld wanneer profielwijzigingen mislukken | Gebouwd | Een mislukte profielwijziging geeft uitleg. Bij een bezette gebruikersnaam blijft je invoer staan. |
| 9 | Maak wachtende trainingen herstelbaar | Gebouwd | Bekijk een wachtende sessie en bewaar die als JSON. Herstel onder hetzelfde account met de oorspronkelijke ontvangstbevestiging. |
| 10 | Test de volledige training bij iedere release | Gedeeltelijk | De browsertests controleren onder meer hervatten, wisselen, herstellen, opnieuw verzenden en accountwisseling met testgegevens. Maak een geslaagde test verplicht vóór publicatie. |

## 2 · Sneller trainen

| Nr. | Onderdeel | Status | Resultaat of eerstvolgende test |
|---:|---|---|---|
| 11 | Kopieer naar alle resterende sets | Gebouwd | Kopieer gewicht, herhalingen of beide naar latere open gewone sets. Ongedaan maken blijft mogelijk. |
| 12 | Onthoud de stand van een toestel | Gebouwd | De vaste toestelnotitie staat los van de trainingsnotities. Ze blijft lokaal per gebruiker, oefening en gewichtseenheid. |
| 13 | Voeg een focusweergave toe | Gebouwd | Focus toont één oefening. Je kunt wisselen via de keuzelijst en met één tik terug naar het overzicht. |
| 14 | Maak de rusttimer persoonlijk | Gebouwd | Kies geluid en trilling afzonderlijk onder Meer. De teller blijft zichtbaar. Ondersteuning hangt af van de browser. |
| 15 | Pauzeer de trainingsduur | Gebouwd | De trainingstijd kan los van de rusttimer worden gepauzeerd. De pauze blijft op dit toestel na herladen behouden. |
| 16 | Maak opwarmsets in één keer | Gedeeltelijk | De percentages zijn instelbaar en er is een voorbeeld. Afronding gebruikt de gewichtsstap. Koppel ook de exacte schijvenvoorraad. |
| 17 | Toon alternatieven bij een bezet toestel | Gebouwd | Tot drie suggesties bij een wissel op basis van spiergroep, bewegingsnaam, richting en beschikbaar materiaal. Dit zijn suggesties, geen gelijkwaardige gewichten. |
| 18 | Bewaar materiaal per locatie | Gebouwd | Fitness en Thuis bewaren aparte materiaalkeuzes en schijven op het toestel. Zoeken en alternatieven volgen de keuze. |
| 19 | Ondersteun seconden en afstanden | Open | Test 45 seconden planken en 500 meter roeien in 2 minuten, inclusief offline opslag en aparte grafieken voor tijd en afstand. |
| 20 | Maak hulpgewicht en extra gewicht expliciet | Open | Toon “20 kg hulp” en “+20 kg” afzonderlijk. Rangschik records per variant en leg de volumeberekening uit. |
| 21 | Laat links en rechts apart invoeren | Open | Laat gelijke kanten de standaard blijven. Bij afwijking tellen 10 links en 8 rechts met 12 kg samen als 216 kg. |
| 22 | Geef aan of gewicht per hand geldt | Open | Onthoud “per hand” of “samen” per oefening en toon vóór opslaan wat meetelt voor het volume. |
| 23 | Bewaar het werkelijke aantal schijven | Gebouwd | Beperk het aantal paren per maat. De calculator kiest het hoogst haalbare gewicht tot aan het doel. |
| 24 | Maak een schema van een geslaagde vrije training | Gebouwd | Maak vanuit een afgeronde training een schema. Kies oefeningen, sets en herhalingen. Gewichten, vinkjes en notities blijven bij de training. |
| 25 | Vergroot vaak gebruikte tikvlakken | Gedeeltelijk | Verschillende knoppen zijn vergroot en op 320 en 390 pixels gecontroleerd. Test nog met grote letters, VoiceOver en het echte iPhone-toetsenbord. |
| 26 | Maak de schemabouwer zonder slepen bruikbaar | Gebouwd | Gebruik Omhoog en Omlaag voor dagen en oefeningen. Bij een opslagfout wordt de oude volgorde hersteld. Een praktijktest met VoiceOver blijft open. |

## 3 · Planning en vooruitgang

| Nr. | Onderdeel | Status | Resultaat of eerstvolgende test |
|---:|---|---|---|
| 27 | Maak een verkorte training met één keuze | Gebouwd | Meer → Training inkorten. Kies 20, 35 of 60 minuten en vink hoofdoefeningen aan. Je ziet vooraf wat vervalt. Begonnen oefeningen en supersets blijven samen. |
| 28 | Schuif een gemiste dag door | Open | Verplaats alleen deze sessie of schuif de rest mee. Laat vooraf tonen welke dagen veranderen en maak terugdraaien mogelijk. |
| 29 | Laat schema’s een vaste volgorde volgen | Gebouwd | Kies per schema tussen weekdagen en een vaste volgorde. Vandaag stelt in een rotatie de volgende trainingsdag voor en slaat rustdagen over. |
| 30 | Laat een nieuw lid snel beginnen | Open | Vraag optioneel naar trainingsdagen, tijd en materiaal. Laat overslaan toe en bied één passend schema met uitleg aan. |
| 31 | Bouw programma’s met meerdere weken | Open | Kopieer een week en wijzig het aantal sets of de belasting voor week vier zonder de eerste drie weken te veranderen. |
| 32 | Toon wat er na een training veranderde | Open | Vergelijk uitgevoerd en gepland bij afronden. Laat per wijziging kiezen tussen eenmalig en toepassen op toekomstige trainingen. |
| 33 | Maak doelen met herhalingen of frequentie | Gebouwd | Volg afgeronde trainingen per kalenderweek, reps in één werkset of gewicht bij een minimumaantal reps. De app beoordeelt de uitvoering niet. |
| 34 | Toon meerdere soorten persoonlijk record | Gebouwd | Na afloop zie je aparte records voor gewicht, herhalingen bij hetzelfde gewicht, werkvolume en geschatte 1RM. Een eerste meting is een startpunt. |
| 35 | Vergelijk de laatste drie trainingen vanuit de set | Gebouwd | Via het oefenpaneel laad je online tot drie eerdere sessies met alle werksets en sessienotities. Offline is de laatste bewaarde prestatie beschikbaar. |
| 36 | Verklaar verschillen tussen twee periodes | Open | Vergelijk twee even lange periodes. Splits het verschil op in trainingsdagen, werksets, herhalingen en gewicht. Geef ontbrekende gegevens aan. |
| 37 | Maak een persoonlijk weekoverzicht | Open | Toon geplande en uitgevoerde trainingen, één vooruitgang en één aandachtspunt. Laat elk cijfer doorklikken naar de bronsessies. |
| 38 | Maak herhalingen in reserve begrijpelijk | Gebouwd | Tik in RIR voor uitleg. Een eventueel schemadoel en een schatting bij een bekend maximum staan apart. Een leeg antwoord blijft leeg bij nieuwe sets. |
| 39 | Vergelijk vergelijkbare prestaties | Open | Filter op locatie en uitvoering. Houd een gepauzeerde en gewone bench press gescheiden tenzij de gebruiker ze samen wil bekijken. |
| 40 | Vind oude trainingen sneller terug | Gebouwd | Combineer periode, status en zoekterm. Ook Nederlandse synoniemen, oefeningsnamen en notities tellen mee. |
| 41 | Voeg eigen zoeknamen en Nederlandstalige uitleg toe | Open | Laat een toestelnaam als alias opslaan. Test die alias online en offline. Begin met de meest gekozen oefeningen. |
| 42 | Maak foto’s optioneel offline beschikbaar | Open | Bied “Download foto’s van mijn schema” met bestandsgrootte, voortgang en een knop om alleen deze foto’s te wissen. |
| 43 | Laat zien hoe actueel het lokale schema is | Gebouwd | Het offline scherm toont de laatste download en een waarschuwing als handmatig vernieuwen mislukt. Een actief concept behoudt zijn eigen sets. |
| 44 | Maak opslag en toestelwissels voorspelbaar | Open | Voeg een controle van opslagruimte, account en wachtrij toe. Waarschuw vóór uitloggen als nog iets wacht. Geef een optie om gesynchroniseerde lokale gegevens te wissen. |
| 45 | Importeer bestaande trainingen | Open | Ondersteun eerst een gecontroleerd CSV-formaat. Toon voorbeeldrijen, onbekende oefeningen en mogelijke dubbels voordat iets wordt opgeslagen. |
| 46 | Bied een volledige persoonlijke back-up | Open | Neem ook schema’s, datums, eenheden, doelen en notities op. Test export en herstel in een leeg testaccount en vergelijk alle aantallen. |

## 4 · Coaching en uitbreiding

| Nr. | Onderdeel | Status | Resultaat of eerstvolgende test |
|---:|---|---|---|
| 47 | Geef de coach een takenlijst | Open | Laat zien wie een vraag heeft, welke training afwijkt van het schema en welke feedback nog openstaat. Pauzeweken tellen niet als achterstand. |
| 48 | Voeg een korte evaluatie na de training toe | Open | Laat de sporter kiezen tussen “te licht”, “goed” of “te zwaar”, met optionele toelichting en expliciete keuze om te delen. |
| 49 | Koppel feedback aan een oefening of set | Open | Laat een coach een opmerking koppelen aan de juiste training en set. De sporter kan die bij de volgende sessie openen. |
| 50 | Toon de wijzigingen van een coach | Open | Toon vóór de volgende training de oude en nieuwe opdracht naast elkaar en vermeld de ingangsdatum. Bewaar de vorige versie. |
| 51 | Maak delen per onderdeel inzichtelijk | Open | Geef een voorbeeld vanuit het perspectief van de ontvanger. Test apart notities, foto’s en metingen, ook nadat de koppeling is ingetrokken. |
| 52 | Probeer videofeedback met een kleine groep | Open | Begin met één optionele video per oefening, alleen voor een gekozen coach. Voorzie verwijdering, een bewaartermijn en duidelijke toegangscontrole. |
| 53 | Laat gebruikers het menu vereenvoudigen | Open | Laat modules verbergen en veelgebruikte acties vastzetten zonder gegevens te verwijderen. De gebruiker kan altijd terug naar standaard. |
| 54 | Maak herinneringen persoonlijk | Open | Laat tijd, trainingsdagen en stille uren kiezen. Sla een herinnering over na een afgeronde training en test de overgang naar zomertijd. |
| 55 | Laat voeding gisteren corrigeren | Gebouwd | Kies in Voeding een eerdere datum en bewerk dezelfde dagregistratie. |
| 56 | Toon meerdere lichaamsmetingen als trend | Gebouwd | Kies een lichaamsmeting en periode of vergelijk twee eigen foto's. Een actieve coach krijgt alleen toegang tot foto's die je expliciet deelt. |
| 57 | Test met vijf sporters in een echte fitnesszaal | Open | Laat zonder uitleg een set herhalen, een toestel wisselen en offline hervatten. Meet tijd, tikken, vergissingen en hulpvragen vóór en na elke wijziging. |
| 58 | Meet snelheid zonder trainingsinhoud te verzamelen | Open | Meet de tijd tot de eerste bruikbare set en het aandeel mislukte synchronisaties. Stuur geen gewichten, namen, berichten of notities mee. |
| 59 | Probeer een rusttimer op het vergrendelscherm | Open | Maak eerst een klein iOS-prototype met ActivityKit. Test vergrendelen, pauzeren en hervatten. Dit vraagt een native uitbreiding van de huidige webapp. |
| 60 | Koppel afgeronde trainingen aan Apple Gezondheid | Open | Start met een optionele native HealthKit-koppeling voor afgeronde trainingen. Test toestemming intrekken en een tweede synchronisatie van dezelfde training. |
| 61 | Onderzoek zelfstandig loggen op Apple Watch | Open | Test eerst één oefening met gewicht, herhalingen en timer. Controleer offline gedrag en gelijktijdige wijzigingen op de telefoon vóór je uitbreidt. |

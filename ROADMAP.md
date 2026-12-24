# GymApp · Voortgang van het verbeterplan

**55 gebouwd · 6 voorbereid voor praktijktests**

De nummers volgen het rapport van 20 december 2026. Gebouwd betekent dat de functie in deze versie zit. De mobiele controles gebruiken Chromium en een gesimuleerde server. Tests met sporters en fysieke Apple-toestellen staan apart.

## Zo probeer je het

1. Open [Vandaag](https://gymtotalchi.vercel.app/dashboard) online en wacht tot de offline gegevens beschikbaar zijn.
2. Start een training. Open de balk onder de oefeningsnaam voor de gewichtsstap in het advies, de vergelijking, toestelnotities en opwarming. Wijzig de stap via ± bij de set.
3. Via **Meer** pas je de signalen aan of maak je de training korter. **Focus** toont één oefening per keer.
4. Bekijk bij een onderbroken verbinding de wachtrij in [Offline trainen](https://gymtotalchi.vercel.app/offline). Een export bevat privégegevens. Bewaar het bestand zorgvuldig.
5. Open een afgeronde training om een schema te maken. Test de verplaatsknoppen en kies de dagvolgorde in het schema.
6. Stel bij [Doelen](https://gymtotalchi.vercel.app/goals) bijvoorbeeld een doel van 80 kg voor minstens 8 herhalingen in. Bekijk je metingen bij [Lichaam](https://gymtotalchi.vercel.app/body).
7. Ga naar [Jouw week](https://gymtotalchi.vercel.app/planning) om een gemiste training op te schuiven of een periode te vergelijken. Via [Meer](https://gymtotalchi.vercel.app/menu) kun je Jouw week vastzetten.
8. Tik in een open set op **Meten**. Kies bijvoorbeeld **Afstand**, tik op **500 m**, vul 120 seconden in en vink af. Met **Kopieer naar volgende open sets** kun je de waarden en meetwijze overnemen. Na de laatste gewone werkset kun je dezelfde prestatie in één tik herhalen.
9. Ga naar [Voortgang](https://gymtotalchi.vercel.app/progress) en kies bij **Andere meetwijzen** de oefening. Open onder de grafiek de beste set per training.
10. Kies [Snelle start](https://gymtotalchi.vercel.app/start) voor één voorstel met 1 tot 4 trainingsdagen, ongeveer 20, 35 of 60 minuten en je beschikbare materiaal. Pas na **Maak dit schema** wordt het bewaard.
11. Open je schema en kies **Meerweekse planning**. Selecteer een startmaandag en stel week één in. Kopieer in week vier de eerste week, pas de belasting aan en bewaar het programma. Voor offline gebruik moet de download bijgewerkt zijn.
12. Na afloop van een geplande training zie je **Gepland en uitgevoerd**. Vink bijvoorbeeld alleen het aantal herhalingen aan en kies **Basisschema aanpassen**. Aparte weekdoelen blijven voorrang krijgen.
13. Open [Oefeningen](https://gymtotalchi.vercel.app/exercises), kies een oefening en bewaar een **Eigen zoeknaam** zoals Blauw toestel 4. Zoek die naam opnieuw tijdens een offline training.
14. Kies [Offline trainen](https://gymtotalchi.vercel.app/offline), vernieuw je schema’s en tik op **Download foto’s van mijn schema**. Open daarna in vliegtuigstand een oefening via het pictogram naast de naam.
15. Kies bij [Statistieken](https://gymtotalchi.vercel.app/stats) een periode en open een oefening onder **Meeste werksets** om de afzonderlijke prestaties te bekijken.
16. Kies [Prestaties vergelijken](https://gymtotalchi.vercel.app/compare). Open onder een training **Locatie en toestel toevoegen** en voer bijvoorbeeld Gent, A4 en Met pauze in. Filter daarna op A4.
17. Ga naar [Jouw gegevens](https://gymtotalchi.vercel.app/transfer). Kies **CSV inlezen**, download het voorbeeld en controleer de herkende sets. Pas na bevestiging wordt iets toegevoegd.
18. Synchroniseer al je toestellen. Kies **Back-up downloaden** en bewaar het onversleutelde JSON-bestand privé. **Herstellen** toont vooraf de ontbrekende gegevens en laat bestaande trainingen ongemoeid.
19. Open via [Historie](https://gymtotalchi.vercel.app/history) een afgeronde training. Kies **Te licht**, **Goed** of **Te zwaar** en bewaar je evaluatie privé of vraag één coach om feedback.
20. Open [Coaching](https://gymtotalchi.vercel.app/coach). Onder **Wat ziet …?** kies je per coach of je metingen en gemarkeerde foto’s deelt. Bestaande koppelingen starten ook met beide opties uit.
21. Open als coach een taak, kies een oefening of set en geef feedback. Bekijk als sporter bij **Vandaag** de nieuwe feedback en schemawijzigingen. Tijdens het online trainen vind je de feedback terug bij de oefening.

22. Kies [Meldingen](https://gymtotalchi.vercel.app/notifications) en open **Mijn herinneringen**. Kies je dagen, tijd in Brussel en stille uren. Na bewaren vervangt dit de oude slimme herinneringen.
23. Open [Instellingen](https://gymtotalchi.vercel.app/settings) en kies **Snelheid en praktijktest** om de meting op dit toestel te starten. **Stop en wis tellers** verwijdert de snelheidsmetingen. De testresultaten kun je apart wissen.
24. Voor de [Apple-proef](apple/README.md) is de afzonderlijke GymPilot-app nodig. Een proefbestand voor Gezondheid staat bij afgeronde trainingen met een geldige duur.

## Wat nog praktijkcontrole vraagt

1. Laat vijf sporters op een testaccount elk dezelfde drie taken uitvoeren. Test daarna met toestemming de videofunctie met een coach.
2. Controleer VoiceOver, toetsenbord en push op een fysieke iPhone.
3. Test de ondertekende Apple-app op twee gekoppelde toestellen. Controleer de timer, dubbele invoer, geweigerde toestemming, offline loggen en conflicten.

## 1 · Betrouwbaarheid

| Nr. | Onderdeel | Status | Resultaat of eerstvolgende test |
|---:|---|---|---|
| 1 | Behoud afgewerkte sets bij een wissel | Gebouwd | Afgevinkte sets blijven bij de oorspronkelijke oefening. Alleen open plekken verhuizen. Nieuwe gewichten blijven leeg. |
| 2 | Maak het gewichtsadvies controleerbaar | Gebouwd | Gelijke werksets en topsets hebben elk hun eigen regel. Open het advies voor de uitleg en de vorige werksets. |
| 3 | Gebruik de echte gewichtsstap | Gebouwd | Het advies volgt de stap van de oefening, ook bij 1,25. Per account en eenheid op het toestel bewaard. |
| 4 | Bewaar de eenheid bij elk gewicht | Gebouwd | Gewichten blijven in kg opgeslagen. Nieuwe invoer bewaart de gekozen eenheid. Bij de eerste wissel naar lb bevestig je dat oudere waarden in kg staan. |
| 5 | Controleer of de hele geschiedenis meetelt | Gebouwd | De browserproef vindt het hoogste gewicht op rij 2.501 en de melding op pagina 51. Op de database is de paginering met gegenereerde gegevens gecontroleerd. Alleen zichtbare meldingen worden als gelezen gemarkeerd. |
| 6 | Benoem werkvolume en totaalvolume apart | Gebouwd | Statistieken tonen totaalvolume inclusief opwarming. De spierkaart en vergelijkingen tonen werkvolume. In gedeelde trainingen, de feed en de samenvatting staan beide waarden. |
| 7 | Gebruik dezelfde kalenderdag in elk scherm | Gebouwd | Historiek, CSV, voeding en de datum bij lichaamsmetingen gebruiken Europe/Brussels. Middernacht getest in zomer en winter. |
| 8 | Meld wanneer profielwijzigingen mislukken | Gebouwd | Een mislukte profielwijziging geeft uitleg. Bij een bezette gebruikersnaam blijft je invoer staan. |
| 9 | Maak wachtende trainingen herstelbaar | Gebouwd | Bekijk een wachtende sessie en bewaar die als JSON. Herstel onder hetzelfde account met de oorspronkelijke ontvangstbevestiging. |
| 10 | Test de volledige training bij iedere release | Gebouwd | De productiebuild wacht op de geslaagde CI- en mobiele controles van dezelfde commit op main. Een mislukte of ontbrekende controle blokkeert de uitrol. |

## 2 · Sneller trainen

| Nr. | Onderdeel | Status | Resultaat of eerstvolgende test |
|---:|---|---|---|
| 11 | Kopieer naar alle resterende sets | Gebouwd | Kopieer gewicht, herhalingen of beide naar latere open gewone sets. Ongedaan maken blijft mogelijk. |
| 12 | Onthoud de stand van een toestel | Gebouwd | De vaste toestelnotitie staat los van de trainingsnotities. Ze blijft lokaal per gebruiker, oefening en gewichtseenheid. |
| 13 | Voeg een focusweergave toe | Gebouwd | Focus toont één oefening. Je kunt wisselen via de keuzelijst en met één tik terug naar het overzicht. |
| 14 | Maak de rusttimer persoonlijk | Gebouwd | Kies geluid en trilling afzonderlijk onder Meer. De teller blijft zichtbaar. Ondersteuning hangt af van de browser. |
| 15 | Pauzeer de trainingsduur | Gebouwd | De trainingstijd kan los van de rusttimer worden gepauzeerd. De pauze blijft op dit toestel na herladen behouden. |
| 16 | Maak opwarmsets in één keer | Gebouwd | Schakel bij de opwarming de stang en schijven van je locatie in. De preview toont de opbouw per kant, slaat gelijke gewichten over en verandert het werkgewicht niet. |
| 17 | Toon alternatieven bij een bezet toestel | Gebouwd | Tot drie suggesties bij een wissel op basis van spiergroep, bewegingsnaam, richting en beschikbaar materiaal. Dit zijn suggesties, geen gelijkwaardige gewichten. |
| 18 | Bewaar materiaal per locatie | Gebouwd | Fitness en Thuis bewaren aparte materiaalkeuzes en schijven op het toestel. Zoeken en alternatieven volgen de keuze. |
| 19 | Ondersteun seconden en afstanden | Gebouwd | Tijd in seconden, afstand in meters met optionele tijd. De test bewaart 45 seconden en 500 meter in 120 seconden offline, heropent en synchroniseert. Aparte grafieken tonen duur, afstand en snelste tijd per gelijke afstand. |
| 20 | Maak hulpgewicht en extra gewicht expliciet | Gebouwd | Minder hulp bij evenveel reps en meer extra gewicht leveren aparte records op. Hulpgewicht telt voor nul in het volume. Alleen de toegevoegde belasting telt bij extra gewicht. |
| 21 | Laat links en rechts apart invoeren | Gebouwd | Voer per kant de reps in of maak ze gelijk. Bij 10 links en 8 rechts met 12 kg toont de app vóór het afvinken 216 kg. Records vergelijken totale reps bij dezelfde belasting. |
| 22 | Geef aan of gewicht per hand geldt | Gebouwd | Per hand telt dubbel, samen telt één keer. Je ziet de berekening en de app hergebruikt de vorige meetwijze per oefening en set. Offline gebruikt ze de gedownloade en nog te versturen trainingen. |
| 23 | Bewaar het werkelijke aantal schijven | Gebouwd | Beperk het aantal paren per maat. De calculator kiest het hoogst haalbare gewicht tot aan het doel. |
| 24 | Maak een schema van een geslaagde vrije training | Gebouwd | Maak vanuit een afgeronde training een schema. Kies oefeningen, sets en herhalingen. Gewichten, vinkjes en notities blijven bij de training. |
| 25 | Vergroot vaak gebruikte tikvlakken | Voorbereid | Grotere knoppen en invoervelden, toetsenbordfocus in de oefeningkiezer, controles op smalle schermen met grote tekst en automatische toegankelijkheidscontrole. Test VoiceOver en de toetsenbordweergave op een iPhone. |
| 26 | Maak de schemabouwer zonder slepen bruikbaar | Gebouwd | Gebruik Omhoog en Omlaag voor dagen en oefeningen. Bij een opslagfout wordt de oude volgorde hersteld. Een praktijktest met VoiceOver blijft open. |

## 3 · Planning en vooruitgang

| Nr. | Onderdeel | Status | Resultaat of eerstvolgende test |
|---:|---|---|---|
| 27 | Maak een verkorte training met één keuze | Gebouwd | Meer → Training inkorten. Kies 20, 35 of 60 minuten en vink hoofdoefeningen aan. Je ziet vooraf wat vervalt. Begonnen oefeningen en supersets blijven samen. |
| 28 | Schuif een gemiste dag door | Gebouwd | Via Jouw week verplaats je één training of ook de volgende open trainingen in die week. Bekijk de datums en draai de laatste verplaatsing per schema terug. Vaste weekdagen blijven staan. |
| 29 | Laat schema’s een vaste volgorde volgen | Gebouwd | Kies per schema tussen weekdagen en een vaste volgorde. Vandaag stelt in een rotatie de volgende trainingsdag voor en slaat rustdagen over. |
| 30 | Laat een nieuw lid snel beginnen | Gebouwd | Snelle start is optioneel. Je kiest dagen, tijd en materiaal en krijgt één voorstel met oefeningen, sets en herhalingen per dag. Pas na bevestiging maakt de app een nieuw schema. |
| 31 | Bouw programma’s met meerdere weken | Gebouwd | Programma’s duren 1 tot 12 kalenderweken vanaf maandag. Kopieer weekdoelen, wijzig sets of gewicht en draai de laatste wijziging terug. Ook offline wordt de week bepaald bij aanvang van de training. |
| 32 | Toon wat er na een training veranderde | Gebouwd | De app bewaart bij de start de doelen van die dag. Na afronden kies je per vergelijkbaar verschil wat in je basisschema komt. Overgeslagen of extra oefeningen en wisselende waarden worden niet automatisch overgenomen. Een verouderde wijziging wordt geweigerd. |
| 33 | Maak doelen met herhalingen of frequentie | Gebouwd | Volg afgeronde trainingen per kalenderweek, reps in één werkset of gewicht bij een minimumaantal reps. De app beoordeelt de uitvoering niet. |
| 34 | Toon meerdere soorten persoonlijk record | Gebouwd | Na afloop zie je aparte records voor gewicht, herhalingen bij hetzelfde gewicht, werkvolume en geschatte 1RM. Een eerste meting is een startpunt. |
| 35 | Vergelijk de laatste drie trainingen vanuit de set | Gebouwd | Via het oefenpaneel laad je online tot drie eerdere sessies met alle werksets en sessienotities. Offline is de laatste bewaarde prestatie beschikbaar. |
| 36 | Verklaar verschillen tussen twee periodes | Gebouwd | Vergelijk de laatste 7 of 28 dagen met de vorige even lange periode. Bekijk dagen, werksets, reps, gewicht per belaste rep en werkvolume. De cijfers verwijzen naar de bronsessies. |
| 37 | Maak een persoonlijk weekoverzicht | Gebouwd | Jouw week toont de planning, afgeronde trainingen, gemiste momenten en een aandachtspunt. Bij meer reps met hetzelfde gewicht staan beide sessies erbij. |
| 38 | Maak herhalingen in reserve begrijpelijk | Gebouwd | Tik in RIR voor uitleg. Een eventueel schemadoel en een schatting bij een bekend maximum staan apart. Een leeg antwoord blijft leeg bij nieuwe sets. |
| 39 | Vergelijk vergelijkbare prestaties | Gebouwd | Locatie, toestel en uitvoering zijn per training en oefening instelbaar. Varianten en meetwijzen blijven gescheiden. Een tweede oefening toevoegen kan via Ook tonen. |
| 40 | Vind oude trainingen sneller terug | Gebouwd | Combineer periode, status en zoekterm. Ook Nederlandse synoniemen, oefeningsnamen en notities tellen mee. |
| 41 | Voeg eigen zoeknamen en Nederlandstalige uitleg toe | Gebouwd | Privézoeknamen werken online en na downloaden ook in de offline oefeningkiezer. 33 korte Nederlandse gidsen omvatten alle oefeningen uit Snelle start. |
| 42 | Maak foto’s optioneel offline beschikbaar | Gebouwd | Download de beschikbare schemafoto’s per toestel. De app toont omvang en voortgang. Annuleer, werk bij of wis alleen de foto’s. |
| 43 | Laat zien hoe actueel het lokale schema is | Gebouwd | Het offline scherm toont de laatste download en een waarschuwing als handmatig vernieuwen mislukt. Een actief concept behoudt zijn eigen sets. |
| 44 | Maak opslag en toestelwissels voorspelbaar | Gebouwd | Bekijk accountkenmerk, browseropslag, open trainingen en wachtrij in Offline trainen. Uitloggen geeft een waarschuwing. De lokale download kan pas weg wanneer het account geen open of wachtende trainingen heeft. |
| 45 | Importeer bestaande trainingen | Gebouwd | De CSV-import toont voorbeelden, blokkeert onbekende oefeningen en ongeldige rijen en controleert dubbels opnieuw bij bevestiging. |
| 46 | Bied een volledige persoonlijke back-up | Gebouwd | Herstel van de persoonlijke trainingsgegevens in een lege testdatabase is gecontroleerd voor 17 gegevensgroepen. De browsertest controleert ook dat voortgangsfoto’s privé blijven. |

## 4 · Coaching en uitbreiding

| Nr. | Onderdeel | Status | Resultaat of eerstvolgende test |
|---:|---|---|---|
| 47 | Geef de coach een takenlijst | Gebouwd | Bekijk open vragen, nog ongelezen feedback en afwijkingen van toegewezen trainingen van de laatste 28 dagen. Rustdagen leveren geen taak op. |
| 48 | Voeg een korte evaluatie na de training toe | Gebouwd | Bewaar een privébeoordeling met optionele toelichting. Kies zelf een coach en vraag desgewenst om een reactie. |
| 49 | Koppel feedback aan een oefening of set | Gebouwd | Geef feedback bij de oorspronkelijke oefening of set. De sporter kan die bij de volgende online training teruglezen. |
| 50 | Toon de wijzigingen van een coach | Gebouwd | Bekijk de oude en nieuwe opdracht met wijzigingsdatum op Vandaag en in het schema. |
| 51 | Maak delen per onderdeel inzichtelijk | Gebouwd | Bekijk de deelinstellingen vanuit het perspectief van de ontvanger. Metingen en gemarkeerde foto’s hebben aparte toestemming per coach. |
| 52 | Probeer videofeedback met een kleine groep | Voorbereid | De [testlink](https://gymtotalchi.vercel.app/test) bevat een optioneel lokaal videovoorbeeld. Controleer daarna met een sporter en coach in eigen accounts of één gekozen coach het fragment kan openen en na verwijdering geen toegang meer heeft. Gebruik met toestemming één kort fragment van maximaal 3 MB. Toegang vervalt na zeven dagen. |
| 53 | Laat gebruikers het menu vereenvoudigen | Gebouwd | Pas Meer per account op dit toestel aan. Zet onderdelen vast, verberg ze en herstel het standaardmenu. Account en instellingen blijven bereikbaar. |
| 54 | Maak herinneringen persoonlijk | Gebouwd | Eigen dagen, tijd in Brussel en stille uren. De server slaat al afgeronde en gesynchroniseerde dagen over. Zomer- en wintertijd zijn getest. Aflevering op een fysieke telefoon is nog niet bevestigd. |
| 55 | Laat voeding gisteren corrigeren | Gebouwd | Kies in Voeding een eerdere datum en bewerk dezelfde dagregistratie. |
| 56 | Toon meerdere lichaamsmetingen als trend | Gebouwd | Kies een lichaamsmeting en periode of vergelijk twee eigen foto's. Een actieve coach krijgt alleen toegang tot foto's die je expliciet deelt. |
| 57 | Test met vijf sporters in een echte fitnesszaal | Voorbereid | Deel de [testlink](https://gymtotalchi.vercel.app/test) met vijf sporters en laat ze zelfstandig de opdrachten doen. Vraag het tekstresultaat na afloop. Vergelijk per opdracht het aantal geslaagde pogingen zonder hulp, de mediane tijd, tikken en fouten. Tel online hervattingen apart. Er zijn nog geen deelnemersresultaten. |
| 58 | Meet snelheid zonder trainingsinhoud te verzamelen | Gebouwd | Vrijwillige lokale tellers voor de gemiddelde tijd tot de eerste bewerkbare set en het aandeel mislukte uploadpogingen. De statistieken blijven in de browser. |
| 59 | Probeer een rusttimer op het vergrendelscherm | Voorbereid | Kopieer een lopende rusttijd naar GymPilot en pauzeer of hervat via ActivityKit op het vergrendelscherm. Controle op een iPhone staat open. |
| 60 | Koppel afgeronde trainingen aan Apple Gezondheid | Voorbereid | GymPilot vraagt alleen schrijfrecht na bevestiging. Automatische tests voor geweigerde of ingetrokken rechten en dubbele invoer. Controleer ook de echte toestemmingsdialoog en opslag in Gezondheid. |
| 61 | Onderzoek zelfstandig loggen op Apple Watch | Voorbereid | GymWatch bewaart bench press, gewicht, herhalingen en rusttijd offline. De iPhone ontvangt een logboek met CSV-export. Test overdracht na verbindingsverlies met gekoppelde toestellen. |

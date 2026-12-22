# GymPilot voor iPhone en Apple Watch

GymPilot is een aparte proefapp voor iOS 17 en watchOS 10 of hoger. Voor de [publieke GymApp-test](https://gymtotalchi.vercel.app/test) volstaat de browser. Gebruik bij de installatie en controle fictieve gegevens.

## Voorbereiden zonder ontwikkelaarsteam

1. [Download de broncode](https://github.com/Totalchi/gymApp/archive/refs/heads/main.zip) op een Mac en pak het zipbestand uit. Installeer Xcode met de iOS- en watchOS-platformen en open Xcode één keer.
2. Open Terminal in de uitgepakte map waar ook de map `apple` staat. Installeer XcodeGen met `brew install xcodegen` als het ontbreekt.
3. Voer `bash apple/check.sh` uit voor de Swift-tests en de build van de drie onderdelen. Met `bash apple/simulator.sh` bouw je de simulatorversie en start je de automatische controles op beschikbare iPhone- en Watch-simulators. Dit script gebruikt een beschikbare simulator van elk type met voorkeur voor iOS 18 en watchOS 11. Gebruik hiervoor lege testsimulators. Het script sluit ze na afloop af.
4. De [automatische Apple-builds](https://github.com/Totalchi/gymApp/actions/workflows/apple.yml) bieden bij een geslaagde simulatorbuild ook het pakket **GymPilot-Simulator**. Bekijk de tekstbestanden voor de uitgevoerde controles. Zonder beschikbaar apparaat verschijnt een waarschuwing en ontbreekt het bijbehorende testresultaat. Het pakket is uitsluitend bruikbaar in Simulator.

## Op je eigen toestellen zodra je een team hebt

1. Meld je rechtstreeks in Xcode aan met je Apple-account. Zorg dat je team de nodige bevoegdheden voor HealthKit heeft en dat iPhone en Watch gekoppeld zijn. Zet de ontwikkelaarsmodus aan op je testtoestellen.
2. Voer vanuit de hoofdmap `bash apple/install.sh TEAMID1234` uit. Vervang TEAMID1234 door de tien tekens van je eigen Team ID. Het script opent Xcode met automatische ondertekening voor de drie onderdelen, eigen app-ID’s en de bijbehorende Watch-koppeling. Alle instellingen blijven lokaal. Na het opnieuw genereren met de controlescripts voer je deze stap opnieuw uit.
3. Controleer in **Signing & Capabilities** het team voor GymPilot, RestWidget en GymWatch en controleer HealthKit bij GymPilot. Kies je iPhone als bestemming en start **GymPilot** met Run. Installeer GymWatch via de Watch-app op de gekoppelde iPhone als dat niet automatisch gebeurt. Voer onderstaande controles uit. Niemand hoeft een wachtwoord of certificaat te delen.

## Testen op toestellen

- **Rust**. Start in GymPilot een timer, vergrendel de iPhone en controleer de resterende tijd. Pauzeer en hervat op het vergrendelscherm, open GymPilot, vergrendel opnieuw en controleer of de teller op nul eindigt. Stop de activiteit in de app. Vink in de webtraining onder Meer **GymPilot geïnstalleerd** aan. Start een rustperiode en tik op **Kopieer naar GymPilot**. Alleen de eindtijd wordt overgenomen. Later pauzeren of stoppen geldt per app.
- **Gezondheid**. Download bij een afgeronde krachttraining in Historie het bestand voor GymPilot. Open het privébestand op de iPhone, controleer datum en duur en bevestig het schrijven. De koppeling vraagt uitsluitend schrijfrechten voor trainingen. Controleer in Gezondheid dat opnieuw openen en bevestigen geen tweede registratie geeft. Trek toestemming in en controleer dat een nieuwe export wordt geweigerd. Verwijder testbestanden en testtrainingen na afloop. Verwijderingen en wijzigingen worden niet teruggesynchroniseerd.
- **Horloge**. Zet de verbinding uit en log twee sets bench press. Controleer de rusttijd, herstel na herstart en rond af. De Watch bewaart de wachtrij tot de telefoon de lokale opslag bevestigt. Herstel de verbinding. Een identieke verzending wordt genegeerd. Bij een afwijkende versie met hetzelfde nummer blijft de originele versie op de telefoon en blijft het tweede exemplaar op de Watch. Bewaar vanuit de inbox de CSV en bekijk in GymApp bij Jouw gegevens de import voor je bevestigt. Vergelijk ook met een gelijktijdige telefoonsessie om dubbel tellen te voorkomen. Deze proef voegt sessies niet automatisch samen.

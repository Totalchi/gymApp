# GymPilot voor iPhone en Apple Watch

Dit is een ontwikkelversie voor iOS 17 en watchOS 10 of hoger. De webapp installeert deze versie niet. De workflow Apple pilot bouwt de app, de widget en de Watch-app zonder ondertekening en voert de tests in Tests/main.swift uit. Gebruik voor de proef fictieve gegevens.

## Lokaal bouwen

1. Installeer Xcode met iOS en watchOS en installeer XcodeGen. Voer vanuit de hoofdmap `bash apple/check.sh` uit.
2. Open het gegenereerde GymPilot.xcodeproj in Xcode. Selecteer een eigen ontwikkelaarsteam op alle drie de targets. Pas bij een gewijzigde bundle-ID ook de twee onderliggende identifiers en WKCompanionAppBundleIdentifier in project.yml aan en genereer het project opnieuw.
3. Controleer HealthKit op de telefoontarget en installeer de ondertekende app op een gekoppelde iPhone en Apple Watch. Er zijn geen productiecertificaten, accounts of geheime sleutels in deze map.

## Testen op toestellen

- **Rust**. Start in GymPilot een timer, vergrendel de iPhone en controleer de resterende tijd. Pauzeer en hervat in de app, vergrendel opnieuw en controleer of de teller op nul eindigt. Stop de activiteit in de app. Deze timer staat los van de webtimer.
- **Gezondheid**. Download bij een afgeronde krachttraining in Historie het bestand voor GymPilot. Open het privébestand op de iPhone, controleer datum en duur en bevestig het schrijven. De koppeling vraagt uitsluitend schrijfrechten voor trainingen. Controleer in Gezondheid dat opnieuw openen en bevestigen geen tweede registratie geeft. Trek toestemming in en controleer dat een nieuwe export wordt geweigerd. Verwijder testbestanden en testtrainingen na afloop. Verwijderingen en wijzigingen worden niet teruggesynchroniseerd.
- **Horloge**. Zet de verbinding uit en log twee sets bench press. Controleer de rusttijd, herstel na herstart en rond af. De Watch bewaart de wachtrij tot de telefoon de lokale opslag bevestigt. Herstel de verbinding. Een identieke verzending wordt genegeerd. Bij een afwijkende versie met hetzelfde nummer blijft de originele versie op de telefoon en blijft het tweede exemplaar op de Watch. Bewaar vanuit de inbox de CSV en bekijk in GymApp bij Jouw gegevens de import voor je bevestigt. Vergelijk ook met een gelijktijdige telefoonsessie om dubbel tellen te voorkomen. Deze proef voegt sessies niet automatisch samen.

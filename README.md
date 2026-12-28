# Handy-Party

Action-, Karten-, Brett- und Würfelspiele für 2 bis 8 Android-Handys, **ganz ohne Internet**. Einer öffnet den Raum, die anderen spielen mit.
Alleine geht es auch, gegen Computergegner in drei Stärken.

## [⬇ Handy-Party.apk herunterladen](https://github.com/Ulas-lab/handy-party/raw/main/Handy-Party.apk)

Aktuelle Version: **0.8**

1. Auf dem Android-Handy auf den Link tippen und die Datei öffnen.
2. Falls Android fragt: Installieren aus dieser Quelle erlauben.
3. Ab Version 0.7 holt sich die App Updates selbst: auf „Jetzt updaten“ tippen, fertig. Dafür fragt sie beim Start kurz bei GitHub nach der neuesten Version. Alle Mitspieler brauchen dieselbe Version.

Nötig sind Android 7 oder neuer und die Google-Dienste. Die Handys verbinden sich direkt über Bluetooth/WLAN (Google Nearby).

## Spiele

### Action

Alle im **Querformat**, nur die Lava-Flucht spielt ihr hochkant.

- **Panzer-Duell** (2–8): Schüsse prallen ab, auch auf dich
- **Tron-Arena** (2–8): Fahr in keine Spur
- **Bomben-Labyrinth** (2–8): Kisten sprengen, Gegner erwischen
- **Kopfüber-Crash** (2–4): Fahr über die Decke, wirf alle aufs Dach
- **Weltraum-Jagd** (2–4): Laser, Asteroiden, Schwarzes Loch
- **Neon-Hockey** (2–4): Schütz dein Tor
- **Sumo-Kugeln** (2–4): Rempel alle von der Plattform
- **Lava-Flucht** (2–4): Spring nach oben, bevor die Lava kommt

### Karten, Brett und Würfel

Hochkant, nur Karten-Chaos im Querformat.

- **Karten-Chaos** (2–8): wie Uno, bei der letzten Karte „Uno!“ drücken
- **Flotten-Kampf** (2–4): Schiffe versenken
- **Neon-Dame** (2–4): zu dritt oder viert in zwei Teams
- **Würfel-Fieber** (2–8): wie Kniffel, aber alle würfeln gleichzeitig
- **Vier-Knaller** (2–4): Vier gewinnt, jeder hat pro Runde eine Bombe
- **Neon-Mühle** (2–4): zu dritt oder viert in zwei Teams
- **Neon-Schach** (2–4): mit allen Regeln, erlaubte Züge leuchten auf; zu dritt oder viert in Teams
- **Robo-Raten** (2–8): Galgenmännchen mit eigenem Wort oder Zufallswort
- **Rauswurf** (2–4): Laufspiel mit Würfel, Rauswerfen inklusive

Die Bedenkzeit stellt der Gastgeber in der Runde ein: ohne Limit oder 60 Sekunden.

## Musik und Roboterstimme

Jedes Spiel hat eigene Retro-Musik, und ein Roboter sagt Sieger und Verlierer an. Beides kommt vom Handy des Gastgebers; in der Runde lässt es sich auf jedem Handy ein- und ausschalten. Die Stimme nutzt die Sprachausgabe des Handys.

## Für Entwickler

- **Bauen:** `.\gradlew.bat assembleDebug` (Android-SDK-Pfad in `local.properties`), Ergebnis in `%USERPROFILE%\.handy-party-build\app\outputs\apk\debug`.
- **Tests:** `node --test test/`
- **Am PC ausprobieren:** `node dev/server.js`, dann http://localhost:8347 (drei simulierte Handys).

Aufbau in `app/src/main/assets/www`: `room.js` (Raum, Gastgeber rechnet alles), `games/match.js` (Runden und Punkte),
`games/*.js` (je ein Spiel mit Regeln, Computergegner und Zeichnung), `games/brett.js` und `tisch.js` (Ablauf und Ansicht der Brettspiele), `arena.js` (Bild und Steuerung der Actionspiele), `klang.js` (Musik, Geräusche, Stimme), `ui.js` (Bildschirme, Verbindung).
Ein neues Spiel ist eine neue Datei in `games/`, eingetragen in `index.html`.

## Neue Version veröffentlichen

Version in `app/build.gradle` und hier erhöhen, bauen, `Handy-Party.apk` committen, dann `node dev/version.js "Was ist neu"` ausführen, `version.json` committen und beides hochladen. Erst `version.json` macht das Update auf den Handys sichtbar.

## Spielen über das Internet

Der Ordner `server/` enthält die Vermittlung für Internet-Räume (Cloudflare Worker, `npx wrangler deploy` in `server/`). Sie reicht nur Nachrichten weiter und speichert nichts. Ihre Adresse (`wss://…`) gehört in `SERVER` in `ui.js`; ohne Adresse bleibt der Knopf „Über Internet spielen“ aus. Am PC läuft dieselbe Vermittlung im Testserver mit, `?netz=200` simuliert langsames Internet.

# Handy-Party

Action-Minispiele für 2 bis 8 Android-Handys, **ganz ohne Internet**. Einer öffnet den Raum, die anderen spielen mit.
Alleine geht es auch, gegen Computergegner in drei Stärken.

## [⬇ Handy-Party.apk herunterladen](https://github.com/Ulas-lab/handy-party/raw/main/Handy-Party.apk)

Aktuelle Version: **0.4**

1. Auf dem Android-Handy auf den Link tippen und die Datei öffnen.
2. Falls Android fragt: Installieren aus dieser Quelle erlauben.
3. Updates einfach darüber installieren. Alle Mitspieler brauchen dieselbe Version.

Nötig sind Android 7 oder neuer und die Google-Dienste. Die Handys verbinden sich direkt über Bluetooth/WLAN (Google Nearby).

## Spiele

Alle Spiele laufen im **Querformat**, nur die Lava-Flucht spielt ihr hochkant.

- **Panzer-Duell** (2–8): Schüsse prallen ab, auch auf dich
- **Tron-Arena** (2–8): Fahr in keine Spur
- **Bomben-Labyrinth** (2–8): Kisten sprengen, Gegner erwischen
- **Kopfüber-Crash** (2–4): Fahr über die Decke, wirf alle aufs Dach
- **Weltraum-Jagd** (2–4): Laser, Asteroiden, Schwarzes Loch
- **Neon-Hockey** (2–4): Schütz dein Tor
- **Sumo-Kugeln** (2–4): Rempel alle von der Plattform
- **Lava-Flucht** (2–4): Spring nach oben, bevor die Lava kommt

## Für Entwickler

- **Bauen:** `.\gradlew.bat assembleDebug` (Android-SDK-Pfad in `local.properties`), Ergebnis in `%USERPROFILE%\.handy-party-build\app\outputs\apk\debug`.
- **Tests:** `node --test test/`
- **Am PC ausprobieren:** `node dev/server.js`, dann http://localhost:8347 (drei simulierte Handys).

Aufbau in `app/src/main/assets/www`: `room.js` (Raum, Gastgeber rechnet alles), `games/match.js` (Runden und Punkte),
`games/*.js` (je ein Spiel mit Regeln, Computergegner und Zeichnung), `arena.js` (Bild, Steuerung, Ton), `ui.js` (Bildschirme, Verbindung).
Ein neues Spiel ist eine neue Datei in `games/`, eingetragen in `index.html`.

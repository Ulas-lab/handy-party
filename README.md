# Handy-Party

Action-, Karten-, Brett- und Würfelspiele für 2 bis 8 Android-Handys, **ganz ohne Internet**. Einer öffnet den Raum, die anderen spielen mit.
Alleine geht es auch, gegen Computergegner in drei Stärken.

## [⬇ Handy-Party.apk herunterladen](https://github.com/Ulas-lab/handy-party/raw/main/Handy-Party.apk)

Aktuelle Version: **0.24**

1. Auf dem Android-Handy auf den Link tippen und die Datei öffnen.
2. Falls Android fragt: Installieren aus dieser Quelle erlauben.
3. Ab Version 0.7 holt sich die App Updates selbst: auf „Jetzt updaten“ tippen, fertig. Dafür fragt sie beim Start kurz bei GitHub nach der neuesten Version. Alle Mitspieler brauchen dieselbe Version.

Nötig sind Android 7 oder neuer und die Google-Dienste. Die Handys verbinden sich direkt über Bluetooth/WLAN (Google Nearby).

## Zusammen spielen

- **Abstimmen:** Nach jedem Spiel tippt jeder auf „Nochmal!“ oder einen von zwei anderen Vorschlägen. Haben alle gewählt, geht es von allein weiter.
- **Party-Cup:** 3 oder 5 Spiele, Punkte nach Platz, das Finale zählt doppelt, am Schluss gibt es eine Siegerehrung.

## Spiele

### Alle zusammen

- **Raumschiff-Panik** (2–8): Jeder hat andere Knöpfe, und der Befehl auf deinem Handy gehört meist zu einem anderen. Ruft euch zu, was zu drücken ist, und bringt das Schiff durch fünf Sektoren nach Hause (hochkant)

### Action

Alle im **Querformat**, nur die Lava-Flucht spielt ihr hochkant.

- **Panzer-Duell** (2–8): Schüsse prallen ab, auch auf dich
- **Tron-Arena** (2–8): Fahr in keine Spur
- **Bomben-Labyrinth** (2–8): Kisten sprengen, Gegner erwischen; wer raus ist, wirft als Geist vom Rand schwache Bomben
- **Kristall-Bande** (2–4): 3D-Arena, zwei gegen zwei; vier Helden mit eigenem Super, zehn Kristalle holen und zwölf Sekunden festhalten, im Gras verstecken. Kristalle lassen sich zuwerfen, zwei Super kurz nacheinander ergeben ein Team-Super, und zur Halbzeit verändert sich jede Karte
- **Banden-Ball** (2–4): dieselben Helden und Arenen, zwei gegen zwei; wer zuerst drei Tore schießt, gewinnt
- **Letzter Held** (2–4): jeder gegen jeden mit drei Leben; Sterne machen stärker, der Nebel wird enger
- **Turbo-Karts** (2–4): 3D-Rennen mit Drift, Turbo und sechs Items auf vier Strecken
- **Kopfüber-Crash** (2–4): Fahr über die Decke, wirf alle aufs Dach; acht Bahnen von der Achterbahn bis zum Mondkrater, jede Runde eine andere; fünf Fahrzeuge und acht Items, die verrückten erst in späteren Runden
- **Weltraum-Jagd** (2–4): Laser, Asteroiden, Schwarzes Loch
- **Neon-Hockey** (2–4): Schütz dein Tor
- **Sumo-Kugeln** (2–4): Rempel alle von der Plattform
- **Robo-Rumble** (2–4): Je mehr Prozent, desto weiter fliegst du. Hau die anderen aus der Arena!
- **Diebe im Museum** (2–4): Einer ist Wächter mit Taschenlampe und fängt durch Berühren, die anderen klauen im Dunkeln, schleichen lautlos (Rennen hört man), befreien Gefangene, rütteln im Käfig am Gitter und wagen sich an den großen Schatz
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

3D: `games/raum3d.js` ist das gemeinsame Werkzeug, `games/kart3d.js` und `games/kristall3d.js` zeichnen, `3d/three.js` ist ein Auszug aus [three.js](https://threejs.org) (MIT-Lizenz, Bauanleitung in `dev/drei/three-auszug.js`), die Fahrer in `3d/fahrer.js` und die Helden in `3d/helden.js` stammen aus dem Paket „Adventurers“ von [KayKit](https://kaylousberg.com) (CC0). Kann ein Handy kein 3D, erscheint die Strecke von oben; ist es zu langsam, spart das Spiel von selbst Leuchten, Schatten und Auflösung.

## Neue Version veröffentlichen

Version in `app/build.gradle` und hier erhöhen, bauen, `Handy-Party.apk` committen, dann `node dev/version.js "Was ist neu"` ausführen, `version.json` committen und beides hochladen. Erst `version.json` macht das Update auf den Handys sichtbar.

## Spielen über das Internet

„Über Internet spielen“ öffnet einen Raum und verschickt einen Einladungslink. Die Handys verbinden sich direkt miteinander (WebRTC). Damit sie sich finden, tauschen sie über öffentliche MQTT-Vermittler kurz verschlüsselte Verbindungsdaten aus; Adressen stehen oben in `netz.js`. In manchen Netzen, vor allem im Mobilfunk, klappt keine Direktverbindung, dann sagt die App das. Mitspieler sehen gegenseitig ihre Internetadresse.

Der Link führt auf `docs/index.html` (GitHub Pages), die Seite öffnet die App. Testen am PC: `node dev/server.js`; `?netz=200` simuliert langsames Internet, `?dicht=1` eine unmögliche Direktverbindung, `?echt=1` nutzt die echten Vermittler, `?raum=CODE` einen angetippten Link.

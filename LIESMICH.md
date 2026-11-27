# Erst Wochenende, wenn…

Das Freitagsrätsel der EHL Hotelfachschule Passugg. In der letzten Lektion am Freitag lösen Teams zu zweit oder dritt am Handy eine Kette von 4 bis 6 Etappen aus Küchentheorie und Hygiene. Jede gelöste Etappe gibt ein Stück des Wochenend-Codes. Erst mit dem richtigen Code ist Wochenende. Der Beamer zeigt live, wer schon im Wochenende ist, dazu gibt es eine Semesterwertung pro Person.

Die Idee stammt aus der Videoreihe «Erst Wochenende, wenn…» von Radio Energy. Übernommen ist nur das Prinzip; Logo, Farben und Auftritt sind EHL.

Konzept und Bauplan liegen im EHL-Ordner `09 Hilfsmittel/Erst Wochenende/` (nicht in diesem Repo). **Runden mit Unterrichtsinhalt gehören nie in dieses Repo**, nur die neutrale Demo-Runde `beispiel/demo-runde.json`.

## Ausprobieren ohne Firebase (Demo-Modus)

```
node werkzeug/server.mjs
```

Dann `http://localhost:8772/?demo=1` öffnen. Im Demo-Modus bleibt alles in diesem Browser; jedes weitere Fenster ist ein eigenes «Handy».

1. `#/leitung` öffnen, anmelden mit `demo@demo` / `demo1234`.
2. Reiter «Runden»: «Demo-Runde laden», dann «Speichern».
3. Reiter «Klassen»: Klasse mit ein paar Vornamen anlegen.
4. Reiter «Runde starten»: Runde und Klasse wählen. Der Beamer öffnet sich.
5. In weiteren Fenstern `#/t/<Code>` öffnen und als Team beitreten. Am Beamer «Start».

Solange in `js/config.js` kein Firebase-Projekt eingetragen ist, läuft die Seite immer im Demo-Modus.

## Aufbau

| Ort | Inhalt |
|---|---|
| `index.html`, `css/wochenende.css` | Gerüst und Aussehen (EHL-CI) |
| `js/main.js` | zeigt je nach Adresse die passende Ansicht |
| `js/ansicht/` | Startseite, Handy (`handy.js`, Eingaben in `etappen.js`), Leitung, Beamer |
| `js/logik/` | Regeln (`regeln.js`), Antworten prüfen, Runden prüfen, Schiedsrichter, Wertung, Wächter – ohne Browser testbar |
| `js/store/` | Speicher: `demo.js` (Browser) und `firebase.js` (echter Betrieb), gleiche Schnittstelle |
| `js/texte.js` | alle sichtbaren Texte (Sie-Form, ss) |
| `firestore.rules` | Regeln der Datenbank |
| `werkzeug/` | Testserver, Prüfwerkzeug, Lesefassung |
| `tests/` | automatische Tests |

Adressen: `#/` Startseite · `#/t/123456` Handy · `#/leitung` Leitung · `#/beamer/123456` Beamer.

## Wie das Spiel entscheidet

- **Der Laptop der Leitung ist Schiedsrichter.** Die Handys schicken nur Eingaben (Versuch, Tipp, Code). Der Laptop rechnet mit `werteTeam` (`js/logik/richter.js`) den Stand jedes Teams immer vollständig aus allen Eingaben neu und schreibt Stand und Rangliste zurück. Nach einem Neuladen kommt darum dasselbe heraus. Ist der Laptop zu, wartet jedes Urteil, bis er wieder offen ist.
- **Lösungen, Tipps und Beamer-Angaben** liegen nur in der Runde (`runden/{id}`, nur Leitung). Die Handys bekommen den öffentlichen Teil (`oeffentlicherTeil`), und das erst nach dem Start.
- **Regeln** (alle in `js/logik/regeln.js`): falsche Etappe +1 Min., falscher Wochenend-Code +2 Min., Tipp 1 +2 Min., Tipp 2 +4 Min., nach jedem Fehlversuch 15 s Sperre (Versuche in der Sperre zählen nicht). Zeit = Lösungszeit seit Start + Strafen.
- **Semesterpunkte:** Rang 1/2/3 im Wochenende 10/8/6, übrige im Wochenende 4, nicht fertig mit mindestens der Hälfte der Etappen 2, sonst 1, nicht dabei 0.
- **Anderes Handy:** Am Beamer beim Team «⇄». Ein QR-Code übergibt das Team; das alte Handy ist danach gesperrt.
- **Wächter:** Steht die Live-Verbindung eines Handys still (Bildschirm gesperrt, Netzwechsel), sieht es selbst nach (`js/logik/waechter.js`): sofort beim Aufwachen, sonst alle 10 s, solange die Runde läuft oder ein Urteil aussteht.

## Runden erstellen und prüfen

Das Datenformat steht im Bauplan (Abschnitt «Datenformat einer Runde»). Runden liegen als JSON im EHL-Ordner `09 Hilfsmittel/Erst Wochenende/Runden/`.

```
node werkzeug/pruefen.mjs "<Ordner oder Datei>"
node werkzeug/lesefassung.mjs "<runde.json>"
```

Das Prüfwerkzeug meldet Fehler (Exit-Code 1) und Hinweise. Die Lesefassung zeigt alle Etappen mit Lösung, Tipps und Erklärung zum Durchlesen. Hochgeladen wird in der Leitung im Reiter «Runden»; dort wird die Datei nochmals geprüft.

## Tests

```
node --test
```

## Schriften

Die Seite nimmt die EHL-Hausschriften, wenn sie auf dem Gerät installiert sind. Sonst springen die freien Schriften aus `schriften/` ein (Playfair Display, Jost). Gekaufte EHL-Schriften gehören **nicht** in dieses Repo.

## Firebase einrichten (einmalig)

Eingerichtet am 27.11.2026: Projekt `erst-wochenende` (Spark), Web-App «Erst Wochenende Web», Firestore `(default)` in `europe-west6`, Regeln veröffentlicht, Leitungskonto in `einstellungen/leitung` eingetragen. Gegen die echte Datenbank geprüft (Handy ohne Anmeldung, ganzes Spiel mit Beenden und Semesterwertung).

Online seit 27.11.2026: <https://pilman1982.github.io/erst-wochenende/> (GitHub Pages aus `main`, Ordner `/`). Leitung unter `#/leitung`.

Für ein neues Projekt die Schritte aus dem Bauplan, Task 14. Kurz:

1. Projekt «Erst Wochenende» anlegen (Gratis-Stufe), Web-App registrieren.
2. Authentication: E-Mail/Passwort einschalten, Domain `pilman1982.github.io` autorisieren, das Konto der Leitung unter «Benutzer» anlegen.
3. Firestore `(default)` in `europe-west6` (Zürich), Produktionsmodus.
4. Firestore > Regeln: Inhalt von `firestore.rules` einfügen und veröffentlichen.
5. Firestore > Daten: Sammlung `einstellungen`, Dokument `leitung`, Feld `uids` (Array) mit der UID der Leitung.
6. Angaben der Web-App in `js/config.js` eintragen (nicht geheim).

Grenzen der Gratis-Stufe: 50 000 Lese- und 20 000 Schreibvorgänge pro Tag.

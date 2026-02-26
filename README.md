# Dienstplan App MVP

## Inhalt
- `server.py`: Backend (Python HTTP + SQLite)
- `dienstplan.db`: persistente Datenbank (wird automatisch erstellt)
- `index.html`: UI
- `style.css`: Styling
- `app.js`: Frontend-Logik mit API-Anbindung
- `PFLICHTENHEFT.md`: Fachliche Spezifikation

## Start
1. Im Projektordner starten:
   `python3 server.py`
2. Im Browser aufrufen:
   `http://127.0.0.1:8000`

## Umgesetzte Anforderungen
- Echtes Backend mit persistenter SQLite-Datenbank
- Rollen-Separation: Mitarbeiter vs. Teamleiter
- Teamleiter-Login fuer Leitungsfunktionen
- Teamleiter kann neue Mitarbeiter anlegen
- Wunschfrei/Arzttermine mit Deadline bis 15. des Vormonats
- 24/7-Schichtmodell (Frueh, Spaet, Nacht)
- Vertragsstunden pro Mitarbeiter konfigurierbar (Default: 40 Std/Woche)
- Nachtgewichtung in der Planung: Stunden zwischen 23:00 und 06:00 zaehlen doppelt
- Pflichttermine durch Teamleiter
- Krankmeldungen durch Teamleiter (Krank, geplante OP, Dauerkrank) mit Zeitraum
- Monatsplan mit Unterbesetzungswarnungen

## Hinweise
- Teamleiter-Login (MVP): Benutzername `teamleitung`, Passwort `password123`.
- In diesem Stand ist Auth als einfacher Token-Login umgesetzt.

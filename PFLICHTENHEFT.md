# Pflichtenheft - Dienstplan App (MVP)

## Ziel
Web-App zur 24/7-Dienstplanung mit Fristenlogik fuer Wunschfrei/Arzttermine und Pflichtterminen durch Teamleiter.

## Rollen
- Mitarbeiter: Wunschfrei/Arzttermine einreichen, Dienstplan einsehen
- Teamleiter: Mitarbeiter pflegen, Pflichttermine verwalten, Krankmeldungen pflegen, Vertragsstunden pflegen, Monatsplan erstellen/veroeffentlichen
- Admin (optional): Stammdaten und Regeln pflegen

## Fachregeln
- Einreichung fuer Monat M nur bis 15. des Vormonats zulaessig.
- Betrieb deckt taeglich 3 Schichten ab (Frueh, Spaet, Nacht).
- Pro Schicht gilt eine konfigurierbare Mindestbesetzung.
- Standard-Vertragszeit betraegt 40 Stunden pro Woche je Mitarbeiter.
- Teamleiter koennen die Vertragszeit je Mitarbeiter anpassen.
- Nachtstunden zwischen 23:00 und 06:00 werden in der Planung doppelt gewichtet.
- Pflichttermine koennen fuer alle Mitarbeiter hinterlegt werden.
- Teamleiter koennen Krankmeldungen mit Zeitraum erfassen (inkl. geplanter OP, Dauerkrank).
- Pflichttermine haben bei Konflikten Vorrang vor Wunschfrei.

## Datenmodell (MVP)
- Mitarbeiter(id, name)
- Mitarbeiteranlage durch Teamleiter mit Initialwert 40 Std/Woche
- Vertragszeit(mitarbeiter_id, stunden_pro_woche)
- Abwesenheitsantrag(id, mitarbeiter_id, typ, datum, status)
- Krankmeldung(id, mitarbeiter_id, typ, start_datum, end_datum, status)
- Pflichttermin(id, titel, start, ende)
- PlanMonat(id, jahr, monat, status)
- Schichtzuweisung(id, plan_id, datum, schicht, mitarbeiter_id)

## API-Entwurf
- POST /api/requests
- GET /api/requests?month=YYYY-MM
- POST /api/mandatory-events
- GET /api/mandatory-events?month=YYYY-MM
- POST /api/contracts
- GET /api/contracts
- POST /api/employees
- GET /api/employees
- POST /api/sick-leaves
- GET /api/sick-leaves?month=YYYY-MM
- POST /api/plans/generate
- GET /api/plans/:id
- POST /api/plans/:id/publish

## Validierungen
- Deadline-Pruefung bei Antragserstellung
- Start < Ende bei Pflichtterminen
- Start <= Ende bei Krankmeldungen
- Stunden/Woche > 0 bei Vertragszeit
- Unterbesetzung als Warnung im Planlauf
- Ueberschneidungen mit Pflichtterminen bei Schichtzuweisung vermeiden

## Nicht-funktionale Anforderungen
- Responsive auf Desktop/Mobil
- Nachvollziehbare Fehlermeldungen
- Erweiterbar fuer Arbeitszeitgesetz/Qualifikationen/Fairnessregeln

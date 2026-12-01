# ICT QUANT Integration — Wickline Command Center

**Stand:** 2026-11-30 · Branch `ap-6.0-ict-quant-command-center`
(Basis `c311e8a` = v0.1.17, MIT). Upstream `keptaduona/wickline`
unverändert; eigener Fork = `origin`.

## Was ergänzt wurde

- `public/ictquant.html` — integrierte Command-Center-Seite (kein iframe).
- `public/css/ictquant.css` — ICT-QUANT-Design (#0A0A0A / #00FFC8),
  bestehendes Theme unberührt.
- `public/js/ictquant/api-client.js` — API-Client: Cookie-Auth, CSRF,
  Timeouts, sichere GET-Retries, Correlation IDs, WS-Events mit
  Duplikatsfilter. **Keine Exchange-Secrets im Browser.**
- `public/js/ictquant/command-center.js` — 12 Bereiche (Overview,
  Markets & Charts, Asset Universe, ICT Context, Research & Signals,
  Exchanges & API, Paper Trading, Portfolio & Orders, Risk Management,
  Kill Switch, System Health, Settings).
- `index.html` — Topbar-Button „ICT QUANT"; natives Paper-Trading
  gekennzeichnet als **WICKLINE LOCAL PAPER — STANDALONE**
  (nicht mit ICT-QUANT-Paper-Konten vermischt).

## Architektur-Regeln

- Python/ICT-QUANT ist autoritativ; keine ICT-, Risk- oder
  Order-Berechnungen in JavaScript.
- Backend = Same-Origin `/api/v1` (keine frei konfigurierbaren
  Backend-Adressen, kein SSRF).
- Ohne erreichbares Backend bleibt Wickline vollständig standalone
  nutzbar (verifiziert: ehrliches Statusbanner, kein Scheinzustand).
- Kill-Switch-Pill zeigt bei unbekanntem Zustand „UNKNOWN (fail closed)";
  der Browser setzt nie selbst NORMAL.
- Community-Skript-Sandbox unverändert — kein Zugriff auf ICT-QUANT-API,
  Credentials, Portfolio oder Kill Switch.

## Backend-Gegenstück

ICT-QUANT-Repository, Branch `ap-6.0-wickline-command-center`:
`backend/app/auth/` (Operator-Auth, Rollen ADMIN/OPERATOR/READ_ONLY,
CSRF, Rate Limiting, Fail-Closed) + Command-Center-Endpoints
(`/api/v1/overview`, `/system-health`, `/kill-switch/*`) +
Auth-Wiring der AP-5.0-Endpoints.
Vollständiger Bericht: `docs/AP-6.0-WICKLINE-COMMAND-CENTER.md`.

## Nachtrag: Final Integration (AP-6.0)

- **Native Chart-Manager-Integration:** `chart-view.js` besitzt eine
  additive `chartExtensions`-Registry; `js/ictquant/chart-extension.js`
  bindet ICT-Overlays an die bestehenden `ChartView`-Instanzen
  (`view.main` + eigene `createSeriesMarkers`-Instanz). `markets-page.js`
  nutzt `new ChartView(...)` — keine zweite Chart-Engine.
- **Overlay-Engine** (`overlay-engine.js`): 14 Familien (Structure, BOS,
  MSS, Displacement, CISD, FVG, Dealing Ranges, EQH, EQL, LiquidityPool,
  LiquiditySweep, LiquidityReclaim, Touch, Fractal); Zonen aus
  `fvg_high/fvg_low/fvg_type`, `range_high/range_low` (DEALING_RANGE nie
  als Richtung), Pool-Zonen `zone_high/zone_low`, Fractals am `pivot_time`
  mit Sichtbarkeit erst ab `confirmed_at`.
- **LWC v5.3.0:** `chart.addSeries(LWC.CandlestickSeries, …)` +
  `createSeriesMarkers()`; Vendor-Pfad `../../vendor/lightweight-charts.mjs`.
- **WebSocket-Client:** Heartbeat, Backoff-Reconnect, Duplikat-/Seq-Filter,
  Snapshot-Recovery; fehlgeschlagener Handshake → REST-Session-Probe →
  kontrollierte Re-Auth (Login-Formular) statt Endlos-Reconnect.
- **UI:** Topbar + linke Sidebar (240 px) + Main; Login-Design; CSS unter
  `#ict-root` gekapselt; `body:has(> #ict-root)` neutralisiert Wickline's
  `body{display:grid}` auf der Command-Center-Seite; Responsive bis
  390 px (Drawer).

## Nachtrag: Portfolio-Ansicht (echte Account-Daten)

Profilkarten haben „Account-Daten laden (READ-ONLY)" (Wallet-Balance,
Asset-Tabelle, Positions-Tabelle, Account-ID, Datenzeitpunkt) —
ausschliesslich GET-Requests, serverseitige Entschlüsselung, keine
Secrets im Browser. Testnet-Beispiel: Account-ID 257916 (CONNECTED);
Demo aktuell CREDENTIALS_INVALID (Key für Demo-Endpunkt ungültig).

## Nachtrag: Signierte READ-ONLY-Account-Tests

Der Connection-Test führt echte signierte Bybit-V5-Abfragen aus
(READ-ONLY). Profilkarten zeigen „Authentifizierter Account"
(account_identifier/NOT_AVAILABLE) und ehrliche Statuswerte
(CREDENTIALS_INVALID/CREDENTIAL_UNAVAILABLE/CONNECTION_ERROR u.a.);
CONNECTED nur bei erfolgreicher authentifizierter Abfrage. TLS-
Verifikation aktiv (certifi-CA). Keine Secrets im Browser.

## Nachtrag: Persistente Exchange-Profile

Profil-Karten zeigen `credential_status` (inkl. CREDENTIAL_UNAVAILABLE)
und eine maskierte Credential-Anzeige (`GET /credentials/{id}` liefert
ausschliesslich ••••-Metadaten). Profile überleben Backend-Neustarts;
Rotation/Deaktivierung/Löschung funktionieren persistent. Keine Secrets
im Browser.

## Nachtrag: Paper Persistence & Recovery

Die Paper-Seite zeigt Recovery-Zustaende (RECOVERY_REQUIRED /
RECONCILIATION_REQUIRED) mit Recovery-Status-Anzeige und
„Recovery durchfuehren"-Button (autorisiert); Start/Pause/Resume erst
nach erfolgreicher Backend-Pruefung aktiv. Fehlerbanner ueberleben den
Refresh (alertBox). Backend bleibt autoritativ, keine optimistischen
Statuswechsel.

## Nachtrag: Finale UI-Konsolidierung

Overview als Dashboard (Health/Accounts/Risk/Kill Switch/Market Data),
Paper in getrennte Karten (Session/Account/Orders/Positionen), System
Health als Service-Grid mit Status-Badges; CSS-Status-Vokabular
(UNKNOWN nie gruen, NOT_CONFIGURED nicht rot), Scrollcontainer mit
sticky Tabellen-Header, auto-fit-Grids, kontrolliertes ID-Wrapping.
Responsive-Matrix 6×3 sauber (kein Overflow); Chart-Pipeline
unverändert.

## Nachtrag: Risk / Kill Switch / System Health

Risk-Seite zeigt ausschließlich Backend-Werte (`/api/v1/risk/policy`):
Effective Limits der Ausgangspolicy mit Live-Bestaetigungs-Flag
(NEIN), Regel „restriktivstes Limit gewinnt"; keine Hardcoded-Defaults
mehr. Kill-Switch-Seite: alle Scopes mit letzter Änderung, echte
Audit-Historie, Hinweis „NORMAL ≠ betriebsbereit", Aktionen
Test-Trigger (OPERATOR) + Reset (ADMIN, serverseitig geprüft, UI
aktualisiert erst nach Backend-Bestätigung). System Health: 11
Komponenten mit Quelle/Detail + dokumentierter Aggregationsregel;
UNKNOWN/ERROR nie als HEALTHY.

## Nachtrag: Asset Universe & ICT Context

Asset Universe zeigt die echte Python-Instrument-Registry (2.217
Instrumente) mit Suche/Filter/Sortierung/Scrolltabelle/Detail
(Datenverfügbarkeit aus ict_events). Klassifikation kommt nur aus
Registry-Feldern. ICT Context bindet AP-2.0H an: Auswahl
Exchange/Instrument/Market-Typ/Timeframe/as_of, Gruppen
(Market Structure als CURRENT_STATE_ONLY gekennzeichnet, Liquidity,
Sweeps, Displacement, CISD, FVG, Premium/Discount, Dealing Ranges,
Fractals) mit Status/Zeitstempeln/completeness; MTF über die
Backend-Aggregation (`/context/mtf`, Sektionen je Timeframe). Zustände
LOADING/READY/EMPTY/ERROR/NOT_AVAILABLE getrennt; `confirmed_at`-Regel
sichtbar. `/context` erhielt die bestehende Auth (Rolle read).

## Nachtrag: Research & Signals (AP-3.0)

Die Seite zeigt den dokumentierten AP-3.0-Befund klar als
**dokumentierten, nicht aus der DB rekonstruierten** Befund und
unterscheidet ehrlich: HAS_RUNS / NO_RUNS / NOT_CONFIGURED (fehlende
Tabellen) / API-Fehler (401/403/404/Netz getrennt) / [STALE] bei alten
Läufen. Run-Details (Hypothese, Dataset-Hash, Laufzeit, Event-Studies)
und Signal Candidates mit Validierungsstatus kommen aus
`/api/v1/research/*` (READ-ONLY). Keine erfundenen Signale, keine
positive Ergebnisimplikation.

## Nachtrag: Exchanges & API (Credential Management)

Die Seite „Exchanges & API" ist vollständig bedienbar: Profil-Editor
(Name/Exchange/Environment; LIVE gesperrt & nicht wählbar), API-Key-
Eingabe mit Passwort-Feldern + Show/Hide, Felder werden nach dem
Speichern geleert, Secrets gehen ausschließlich an die geschützte API
(nie Local/Session Storage). Gespeicherte Profile zeigen Verbindungs-,
Capability-, Credential- (maskiert) und Aktivierungsstatus; Aktionen:
READ-ONLY-Verbindungstest (echtes Resultat inkl. Fehlerhinweis), Profil
bearbeiten, Credentials rotieren, deaktivieren, löschen (mit
Bestätigung). `api-client.js` erhielt `patch()`/`delete()`.
Verantwortlich bleibt ausschließlich das Python-Backend (AES-256-GCM,
Rollen ADMIN, CSRF).

## Nachtrag: Internal Paper Trading (AP-6.0 §19.7)

Die Paper-Sektion des Command Centers steuert die Python-Paper-Engine
über REST (`/api/v1/paper-sessions…`): Create/Start/Pause/Resume/Stop —
Buttons nur bei tatsächlich passendem Session-Zustand aktiv, Stop mit
Bestätigung. Anzeigen: Session-Status inkl. fünf unabhängiger Zustände
(Session/Engine/Account/Kill Switch/Reconciliation), virtuelles Ledger
(Account), Orders und Positionen (READ) mit ehrlichen
Empty-States (NO_SESSION/NO_ORDERS/NO_POSITIONS) und NOT_AVAILABLE
statt geschätzter Werte. Keine optimistischen Statuswechsel: nach jeder
Aktion wird der Backend-Zustand erneut abgefragt und angezeigt.
Wickline enthält keine Trading-Logik (nur API-Client).
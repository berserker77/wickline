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
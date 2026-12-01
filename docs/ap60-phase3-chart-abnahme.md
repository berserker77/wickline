# AP-6 Phase 3 — Chart-Abnahme: DOM-/Pixel-Ersatznachweis
Datum: 2026-12-01 · Testumgebung: Chromium 1440x900 (zusaetzlich 1920x1080),
document.visibilityState=visible, document.hasFocus()=true, KEIN Cache-/SW-Trick.

HINWEIS: Der Screenshot-Dienst dieser Maschine ist eingefroren (bekanntes
Anzeigeproblem, md5-identische PNGs). Als ERSATZVERFAHREN wurden
Canvas-Pixelanalysen (getImageData-Histogramme) + DOM-Geometrie eingesetzt.
Alle Pixelzahlen unten sind echte gemessene Ausgaben.

## Root Cause des Kernsymptoms (behoben)
`ZonePrimitive._view.renderer` war ein OBJEKT statt Funktion -> LWC-v5-Paint-Pass
warf bei JEDEM Frame `TypeError: this.Kh.renderer is not a function` ->
Kerzen/Indikatoren wurden nie gemalt (nur Grid/Achsen) -> "Daten verschwinden
nach Initialisierung/Datenladen/Anmeldung" (ICT-Extension haengt sich NACH dem
ersten Render an). Fix: `renderer: () => ({ draw })` (Form wie primitives.js
BandFill). Smoke-Test mit Direkt-LWC-Chart renderte korrekt (11.670 Gruenpixel)
-> Engine gesund, Primitive war die Fehlerquelle.

## Kern-Messwerte
- Workspace vor dem Fix: alle 11 Canvas pixel-leer (Histogramm: 1 Farbe).
- Workspace nach dem Fix: Haupt-Pane rot 11.367 / teal 12.088 / sonstige 45.027;
  RSI-Pane violett 1.796 (tolerant 3.323); Achsen beschriftet; 0 Konsolenfehler.
- Volumen (rgba-Blends 45% Alpha): rot 11.160 + gruen 12.110 = 23.270 px.
- EMA #F2A33A: 1.611 px (Workspace) / 11.923 px (ICT-Seite).
- RSI #7E57C2: 1.796 px (Workspace) / 1.518 px (ICT-Seite).

## Tests A-I
- A Workspace BTCUSDT: PASS — 2000 Bars, Candle-Gruppen/Preis-/Zeitachse sichtbar,
  Viewport {1850..2010} von 2000 = aktuelle Kerzen am rechten Rand.
- B Feed-Refresh: PASS — 2 Updates: 2000/2000 konsistent, Viewport stabil
  (Delta 0). Transienter Fehler (Fetch+WS abgelehnt, Fehlerpfad getroffen):
  2000 Bars erhalten, ehrlicher Fehlerhinweis, danach Erholung auf live.
- C Charttyp-Wechsel: PASS — hollow/candles/bars: je 2000/2000 Daten,
  ictBound=true nach JEDEM Wechsel (Rebind), coloredPixel 20.061/25.323/11.665.
- D Indikatoren: PASS — Volumen/EMA 21/RSI 14 alle befuellt (2000/1980/1986)
  und pixel-sichtbar; RSI-Pane 104px ohne Ueberlagerung (top 740).
- E ICT nach Login: PASS — BTCUSDT 5m, 2000 Bars, Volumen/EMA/RSI + 1738 Marker
  + 673 Zonen, Status [READY], aktuelle Kerzen sichtbar (kein Auto-Sprung).
- F Overlay-Refresh: PASS — kein Viewport-Sprung nach reload(); Daten/Marker
  erhalten; focusEvent() springt gezielt (in-range Events 2229/17510;
  aeltere ueber Scroll/LoadOlder erreichbar).
- G Symbol/TF: PASS — ETHUSDT (Instrument-ID 1869, echte ETH-Preise 1676-1690),
  TF 5m->15m->1h (Barbreite 3600s), Events 17603/1683 passend, Indikatoren
  neu berechnet, keine alten Datenreste.
- H Navigation: PASS — 20 Navigationen -> exakt 1 ChartView (vorher 4 Zombies),
  Fokus/kein Leak, Abschluss [READY] + 1736 Marker.
- I Reload: PASS — normaler Reload ohne Cache-Manipulation: Session erhalten,
  Chart + Indikatoren + Overlays + [READY] wiederhergestellt.
- 1920x1080: PASS — beide Seiten ohne horizontalen Overflow, volle Darstellung
  (ICT 611.884 / Workspace 853.304 coloredPixel).

## Standard-Viewport (§4)
Standardansicht = aktueller Marktbereich (bewiesen), kein Auto-Sprung auf
veraltete Events, Preisachse passt zum Candle-Bereich (gemessen 57.300-64.603),
Overlays skalieren die Hauptskala nicht (Sichtfenster unveraendert),
focusEvent = gezielter Sprung (80 Bars Fenster), manuelles Pan/Zoom bleibt
(Ansicht wird beim Laden nie angefasst).

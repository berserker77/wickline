// ICT Overlay Engine (§3) — rendert Python-Backend-Events auf einen
// Lightweight-Charts-Chart. KEINE JS-Nachberechnung von ICT-Logik.
// Temporal Integrity: nur Events mit confirmed_at <= as_of (Replay-T).
// (kein eigener LWC-Import noetig — der Chart wird uebergeben)

export const FAMILIES = {
  market_structure: ['Structure', 'BOS', 'MSS'],
  liquidity: ['EQH', 'EQL', 'LiquidityPool', 'LiquiditySweep', 'LiquidityReclaim', 'Touch'],
  displacement: ['Displacement', 'CISD'],
  fvg: ['FVG'],
  pd: ['DEALING_RANGE'],
  fractals: ['Fractal'],
  liquidations: ['LiquidationLong', 'LiquidationShort'],
};

const FAMILY_LABELS = {
  market_structure: 'Market Structure (BOS/MSS) — CURRENT_STATE_ONLY',
  liquidity: 'Liquidity (EQH/EQL, Pools, Sweeps)',
  displacement: 'Displacement / CISD',
  fvg: 'Fair Value Gaps',
  pd: 'Premium / Discount (Dealing Ranges)',
  fractals: 'Fractals',
  liquidations: 'Liquidationen (echte Liq-Cluster, 24h)',
};

function colorFor(e) {
  const dir = (e.payload && e.payload.direction) || e.direction;
  const bear = dir === 'bearish' || dir === 'range_high';
  const bull = dir === 'bullish' || dir === 'range_low';
  if (e.event_family === 'DEALING_RANGE') return '#00FFC8';
  if (bear) return '#ff4d4d';
  if (bull) return '#00ff9d';
  return '#ffb020';
}

// Zonen-Primitive: zeichnet FVG/Pools/Ranges als Boxen (eigener Renderer,
// keine zweite Chartbibliothek).
class ZonePrimitive {
  constructor() {
    this._zones = [];   // logisch: { t1 (Sek), top, bottom, fill, stroke }
    this._pts = [];     // Pixelkoordinaten, pro Frame neu (updateAllViews)
    this._view = {
      update: () => this._update(),
      // LWC-v5-Vertrag: renderer ist eine FUNKTION, die ein Draw-Objekt
      // liefert (siehe primitives.js BandFill). Ein Objekt hier laesst
      // jeden Paint-Pass mit "renderer is not a function" sterben — die
      // Kerzen/Indikatoren erschienen dann gar nicht erst/verschwanden.
      renderer: () => ({ draw: (target) => this._draw(target) }),
      zOrder: () => 'bottom',
    };
  }
  setZones(zones) { this._zones = zones; }
  updateAllViews() { this._update(); }
  paneViews() { return [this._view]; }
  _update() {
    const chart = this._chart, series = this._series;
    if (!chart || !series) { this._pts = []; return; }
    const ts = chart.timeScale();
    this._pts = this._zones.map((z) => {
      // Zeitstempel → x ueber timeToCoordinate (nicht logicalToCoordinate!)
      const x1 = ts.timeToCoordinate ? ts.timeToCoordinate(z.t1) : null;
      return {
        x1: x1 != null ? x1 : null,
        x2: ts.width ? ts.width() : 1000,
        y1: series.priceToCoordinate(z.top),
        y2: series.priceToCoordinate(z.bottom),
        fill: z.fill, stroke: z.stroke,
      };
    });
  }
  _draw(target) {
    const pts = this._pts;
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      let skipped = 0;
      for (const z of pts) {
        if (z.x1 == null || !isFinite(z.y1) || !isFinite(z.y2)) { skipped++; continue; }
        const y1 = z.y1 * scope.verticalPixelRatio;
        const y2 = z.y2 * scope.verticalPixelRatio;
        const x1 = z.x1 * scope.horizontalPixelRatio;
        const x2 = z.x2 * scope.horizontalPixelRatio;
        if (x2 - x1 <= 0) { skipped++; continue; }
        ctx.fillStyle = z.fill;
        ctx.fillRect(x1, Math.min(y1, y2), x2 - x1, Math.abs(y2 - y1));
        ctx.strokeStyle = z.stroke;
        ctx.lineWidth = scope.horizontalPixelRatio;
        ctx.strokeRect(x1, Math.min(y1, y2), x2 - x1, Math.abs(y2 - y1));
      }
      if (pts.length && !this._logged) {
        this._logged = true;
        console.debug('[ict] Zonen gezeichnet: ' + (pts.length - skipped)
          + ', uebersprungen: ' + skipped + ' (von ' + pts.length + ')');
      }
    });
  }
  attached({ chart, series }) {
    this._chart = chart; this._series = series;
  }
  detached() { this._chart = null; this._series = null; }
}

export class IctOverlayEngine {
  constructor(chart, candleSeries, markersApi) {
    this.chart = chart;
    this.series = candleSeries;
    this._markersApi = markersApi || null;   // LWC v5: createSeriesMarkers()
    this.events = [];
    // Wicklines Candle-Zeitachse ist lokal verschoben (datafeed:
    // bar.time = UTC + localOffset, meta.tzOffset). Event-Zeiten (UTC)
    // muessen denselben Shift erhalten, sonst sitzen Marker neben den
    // zugehoerigen Kerzen.
    this.timeShift = 0;
    this._contextKey = null;
    this._fitDone = false;
    this.config = {
      enabled: true,
      families: { market_structure: true, liquidity: true, displacement: true,
                  liquidations: true,
        fvg: true, pd: true, fractals: true },
      timeframes: {},        // {} = alle; sonst { '5m': true, ... }
      show_unconfirmed: false,
    };
    this._priceLines = [];
    this._primitive = new ZonePrimitive();
    try { candleSeries.attachPrimitive(this._primitive); } catch {}
    this._clickHandlers = [];
  }

  setEvents(events) {
    this.events = events;
    this.render();
  }

  /** ChartView.rebuildSeries() ersetzt die Hauptserie (Charttyp-Wechsel,
   *  Volumen-Indikator): Marker-API, Preislinien und Zonen-Primitive an die
   *  NEUE Serie umhaengen, damit die ICT-Extension die Candles nicht
   *  beschaedigt oder verschwinden laesst. */
  rebind(newSeries, newMarkersApi) {
    if (!newSeries || (newSeries === this.series
        && newMarkersApi === this._markersApi)) return;
    this._clearLines();   // Preislinien gehoeren zur alten Serie
    try { this.series.detachPrimitive(this._primitive); } catch { /* egal */ }
    this.series = newSeries;
    this._markersApi = newMarkersApi || null;
    try { newSeries.attachPrimitive(this._primitive); } catch { /* egal */ }
    this.render(this._asOf);
  }

  /** Zeitverschiebung der Chart-Achse (Sekunden; = view.meta.tzOffset). */
  setTimeShift(sec) { this.timeShift = sec || 0; }

  /** Event-Zeitpunkt in Chart-Achsen-Zeit (UTC + Shift). */
  _t(e) { return Math.floor(Date.parse(e.event_time || e.confirmed_at) / 1000) + this.timeShift; }

  /** Neuer Datenkontext (Symbol|Timeframe): Fit-Initialisierung erlaubt. */
  prepareContext(key) {
    if (key !== this._contextKey) {
      this._contextKey = key;
      this._fitDone = false;
    }
  }

  // Temporal Integrity (§3.6): Replay-T filtert nicht-verfuegbare Events
  filterVisible(asOfMs) {
    return this.events.filter((e) => {
      if (!e.confirmed_at) return false;
      const conf = Date.parse(e.confirmed_at);
      if (asOfMs != null && conf > asOfMs) return false;
      const fam = this._familyOf(e);
      if (!this.config.families[fam]) return false;
      if (Object.keys(this.config.timeframes).length
          && !this.config.timeframes[e.timeframe]) return false;
      return true;
    });
  }

  _familyOf(e) {
    for (const [fam, types] of Object.entries(FAMILIES)) {
      if (types.includes(e.event_family)) return fam;
    }
    return 'market_structure';
  }

  render(asOfMs) {
    if (!this.config.enabled) {
      // LWC v5: Marker werden ueber die Marker-API gesetzt/entfernt —
      // series.setMarkers existiert dort nicht und wuerde das komplette
      // Ausblenden (inkl. Preislinien/Zonen) abbrechen.
      try {
        if (this._markersApi) this._markersApi.setMarkers([]);
        else this.series.setMarkers([]);
      } catch { /* egal */ }
      this._lastMarkers = [];
      this._clearLines();
      this._primitive.setZones([]);
      try { this.chart.timeScale().applyOptions({}); } catch {}
      return;
    }
    // Nur Events im Bereich der GELADENEN Candles zeichnen: jenseits
    // liegende Events sind weder sichtbar noch zaehlbar (§5) und wuerden
    // den Chart mit tausenden Marker belegen.
    const bars = this.series && this.series.data ? this.series.data() : [];
    const b0 = bars.length ? bars[0].time : -Infinity;
    const b1 = bars.length ? bars[bars.length - 1].time : Infinity;
    const vis = this.filterVisible(asOfMs).filter((e) => {
      const t = this._t(e);
      return t >= b0 - 86400 && t <= b1 + 86400;
    });
    const markers = [];
    const zones = [];
    const levels = [];
    for (const e of vis) {
      const p = e.payload || {};
      const time = this._t(e);
      const color = colorFor(e);
      const fam = e.event_family;
      if (fam === 'BOS' || fam === 'MSS') {
        markers.push({ time, position: fam === 'BOS' ? 'aboveBar' : 'belowBar',
          color, shape: fam === 'BOS' ? 'arrowDown' : 'arrowUp',
          text: `${fam} (${e.structure_kind || ''})` });
      } else if (fam === 'LiquiditySweep' || fam === 'LiquidityReclaim'
                 || fam === 'Touch') {
        markers.push({ time, position: 'aboveBar', color, shape: 'circle',
          text: fam === 'LiquiditySweep' ? 'SWEEP'
            : (fam === 'LiquidityReclaim' ? 'RECLAIM' : 'TOUCH') });
      } else if (fam === 'LiquidityPool') {
        // Pool-Zone: zone_low/zone_high aus der liquidiy_pools-Tabelle
        const zhi = parseFloat(p.zone_high ?? p.range_high);
        const zlo = parseFloat(p.zone_low ?? p.range_low);
        if (isFinite(zhi) && isFinite(zlo)) {
          zones.push({ e, top: zhi, bottom: zlo,
            fill: 'rgba(255,176,32,0.08)', stroke: 'rgba(255,176,32,0.45)',
            lifecycle: p.status || 'open' });
        }
      } else if (fam === 'LiquidationLong' || fam === 'LiquidationShort') {
        // Echte realisierte Liquidationen (liquidation_events, 24h-Buckets).
        // HEATMAP: Farb-Intensitaet = Cluster-Staerke (Events + Volumen).
        const zhi = parseFloat(p.zone_high ?? p.range_high);
        const zlo = parseFloat(p.zone_low ?? p.range_low);
        if (isFinite(zhi) && isFinite(zlo)) {
          const isShort = fam === 'LiquidationShort';
          const nEv = Number(p.n_events || 0) || 0;
          const vol = (Number(p.long_volume || 0) || 0)
                    + (Number(p.short_volume || 0) || 0);
          // Score hart auf 0..1 begrenzen (kein NaN je in den Farbwerten).
          let score = Math.max(
            Math.log10(1 + nEv) / Math.log10(80),
            Math.log10(1 + vol) / Math.log10(200));
          if (!isFinite(score)) score = 0.5;
          score = Math.max(0, Math.min(1, score));
          const alpha = 0.25 + score * 0.35;          // 0.25 .. 0.60 sichtbar
          const salpha = 0.75;                        // kräftiger Rand
          zones.push({ e, top: zhi, bottom: zlo,
            fill: isShort ? `rgba(255,77,77,${alpha})`
                          : `rgba(0,255,157,${alpha})`,
            stroke: isShort ? `rgba(255,77,77,${salpha})`
                            : `rgba(0,255,157,${salpha})`,
            lifecycle: 'open' });
        }
      } else if (fam === 'Displacement' || fam === 'CISD') {
        markers.push({ time, position: 'aboveBar', color, shape: 'square',
          text: fam });
      } else if (fam === 'Fractal') {
        // Marker am tatsaechlichen Pivot; Sichtbarkeit erst ab
        // confirmed_at (filterVisible) — Temporal Integrity (§3.3)
        markers.push({ time, position: p.direction === 'low' ? 'belowBar'
            : 'aboveBar', color: '#7a8a86', shape: 'circle',
          text: p.status === 'invalidated' ? 'f?' : 'f' });
      } else if (fam === 'FVG') {
        // Payload-Schluessel gemaess AP-2.x-Engine: fvg_high/fvg_low/fvg_type
        const top = parseFloat(p.fvg_high ?? p.fvg_top ?? p.upper);
        const bottom = parseFloat(p.fvg_low ?? p.fvg_bottom ?? p.lower);
        const dir = (p.fvg_type === 'bullish_fvg' || p.direction === 'bullish')
          ? 'bullish' : 'bearish';
        if (isFinite(top) && isFinite(bottom)) {
          const invalidated = !!p.invalidation_reason;
          zones.push({ e, top, bottom,
            fill: (dir === 'bullish' ? 'rgba(0,255,157,0.10)'
              : 'rgba(255,77,77,0.10)') + (invalidated ? '0' : ''),
            stroke: (dir === 'bullish' ? 'rgba(0,255,157,0.5)'
              : 'rgba(255,77,77,0.5)'),
            lifecycle: p.full_mitigation_at ? 'full'
              : (p.partial_candle_time ? 'partial' : 'open') });
        }
      } else if (fam === 'DEALING_RANGE') {
        const hi = parseFloat(p.range_high ?? p.high);
        const lo = parseFloat(p.range_low ?? p.low);
        if (isFinite(hi) && isFinite(lo)) {
          zones.push({ e, top: hi, bottom: lo, equilibrium: (hi + lo) / 2,
            fill: 'rgba(0,255,200,0.06)', stroke: 'rgba(0,255,200,0.4)' });
        }
      } else if (fam === 'EQH' || fam === 'EQL') {
        const lvl = parseFloat(p.price ?? p.level);
        if (isFinite(lvl)) levels.push({ e, price: lvl });
      }
    }
    markers.sort((a, b) => a.time - b.time);
    this._setMarkers(markers);

    // Price Lines (EQH/EQL) neu setzen
    this._clearLines();
    for (const l of levels.slice(0, 40)) {
      try {
        const line = this.series.createPriceLine({
          price: l.price, color: l.e?.event_family === 'EQH' ? '#ffb020' : '#00FFC8',
          lineWidth: 1, lineStyle: 2,
          title: l.e.event_family,
        });
        this._priceLines.push(line);
      } catch {}
    }

    // Zonen LOGISCH uebergeben (Zeit/Preis); Pixelkoordinaten berechnet
    // der Primitive pro Frame (korrekt bei Zoom/Scroll/Rescale).
    this._primitive.setZones(zones.map((z) => ({
      t1: this._t(z.e),
      top: z.top, bottom: z.bottom,
      fill: z.fill, stroke: z.stroke,
    })));
    try { this.chart.applyOptions({}); } catch {}   // Redraw erzwingen
    this._zones = zones;
  }

  _setMarkers(markers) {
    // Visuelle Dubletten (gleiche Zeit/Shape/Text) entfernen — zwei
    // Datensources koennen dasselbe Event unterschiedlich benennen.
    const seen = new Set();
    markers = markers.filter((m) => {
      const k = `${m.time}|${m.position}|${m.shape}|${m.text || ''}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    this._lastMarkers = markers;   // fuer E2E-Nachweis
    if (this._markersApi && this._markersApi.setMarkers) {
      this._markersApi.setMarkers(markers);
    } else if (this.series.setMarkers) {
      this.series.setMarkers(markers);   // Legacy-Fallback
    }
  }

  _clearLines() {
    for (const l of this._priceLines) {
      try { this.series.removePriceLine(l); } catch {}
    }
    this._priceLines = [];
  }

  // Klick-Auswertung: naechstes Event zum geklickten Zeitpunkt (§3.5)
  eventAt(timeSec, tolSec = 90) {
    const vis = this.filterVisible(this._asOf);
    let best = null, bestD = Infinity;
    for (const e of vis) {
      const t = this._t(e);
      const d = Math.abs(t - timeSec);
      if (d < bestD && d <= tolSec) { best = e; bestD = d; }
    }
    return best;
  }

  /** Einmalige Viewport-Initialisierung pro Datenkontext (§ Zielverhalten):
   *  1. ERST muessen echte Candles geladen sein (sonst warten),
   *  2. dann wird der sichtbare Bereich geprueft,
   *  3. sind darin keine Events, aber historische Events INNERHALB des
   *     geladenen Candle-Bereichs, wird die Ansicht einmalig auf den
   *     Ueberlappungsbereich ausgerichtet — auf tatsaechliche
   *     Candle-Zeitstempel gerastet (keine pauschalen Unix-Zeiten),
   *  4. ohne zeitliche Ueberlappung: KEINE Verschiebung, Statusmeldung,
   *  5. danach bleibt die Nutzeransicht (Pan/Zoom) erhalten; ein
   *     spaeterer Refresh (setEvents) loest KEIN erneutes Fit aus. */
  fitViewportOnce() {
    if (this._fitDone) return 'done';
    if (!this.events.length) { this._fitDone = true; return 'done'; }
    // VERBINDLICH (AP-6 Final): die Standardansicht zeigt IMMER den
    // aktuellen Marktbereich. Beim normalen Laden wird NICHT auf veraltete
    // Events gesprungen — die Ansicht bleibt, wo der Host sie gesetzt hat.
    // Historische ICT-Daten sind gezielt erreichbar (Zoom/Scroll, Temporal
    // Replay, Event-Detail -> focusEvent).
    const bars = this.series && this.series.data ? this.series.data() : [];
    if (!bars.length) return 'wait';   // Candles fehlen noch — Aufrufer wartet
    const times = this.events.map((e) => this._t(e)).filter((t) => isFinite(t));
    const b0 = bars[0].time;
    const b1 = bars[bars.length - 1].time;
    const inBars = times.filter((t) => t >= b0 && t <= b1);
    this._fitDone = true;
    if (!inBars.length) {
      // Datenstand alt gegenueber den Candles: ehrlich kennzeichnen,
      // Ansicht NICHT verschieben.
      this._emitViewportStatus('STALE');
      return 'stale';
    }
    this._emitViewportStatus('READY');
    return 'fitted';   // Ansicht bleibt unangetastet (kein Auto-Sprung)
  }

  /** GEZIELTES Erreichen historischer Events (AP-6 Final): springt nur auf
   *  Benutzeraktion auf den Zeitbereich eines Events (~80 Bars Fenster). */
  focusEvent(ev) {
    const bars = this.series && this.series.data ? this.series.data() : [];
    const t = this._t(ev);
    let iEv = -1;
    for (let i = bars.length - 1; i >= 0; i--) {
      if (bars[i].time <= t) { iEv = i; break; }
    }
    if (iEv < 0 || !bars.length) return false;
    const iTo = Math.min(iEv + 5, bars.length - 1);
    const iFrom = Math.max(0, iTo - 79);
    try {
      this.chart.timeScale().setVisibleLogicalRange({ from: iFrom, to: iTo });
      return true;
    } catch { return false; }
  }

  _emitViewportStatus(state) {
    if (this.onViewportStatus) { try { this.onViewportStatus(state); } catch { /* UI-Fehler egal */ } }
  }

  /** Anzahl Events im aktuell dargestellten Zeitfenster (§5: Ereignisse
   *  ausserhalb des Bereichs duerfen nicht als sichtbar gezaehlt werden). */
  visibleRangeCount(events = null) {
    let range = null;
    try { range = this.chart.timeScale().getVisibleRange(); } catch { /* egal */ }
    const list = events || this.events;
    if (!range) return list.length;
    return list.filter((e) => {
      const t = this._t(e);
      return t >= range.from && t <= range.to;
    }).length;
  }

  setConfig(cfg) { Object.assign(this.config, cfg); this.render(this._asOf); }
  setAsOf(asOfMs) { this._asOf = asOfMs; this.render(asOfMs); }
}

export { FAMILY_LABELS };

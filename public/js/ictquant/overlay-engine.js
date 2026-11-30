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
};

const FAMILY_LABELS = {
  market_structure: 'Market Structure (BOS/MSS) — CURRENT_STATE_ONLY',
  liquidity: 'Liquidity (EQH/EQL, Pools, Sweeps)',
  displacement: 'Displacement / CISD',
  fvg: 'Fair Value Gaps',
  pd: 'Premium / Discount (Dealing Ranges)',
  fractals: 'Fractals',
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
  constructor() { this._zones = []; this._points = new Map(); }
  setZones(zones) { this._zones = zones; }
  updateAllViews() {}
  paneViews() {
    const zones = this._zones;
    return [{
      renderer: {
        draw(target) {
          target.useBitmapCoordinateSpace((scope) => {
            const ctx = scope.context;
            for (const z of zones) {
              const y1 = z.y1 * scope.verticalPixelRatio;
              const y2 = z.y2 * scope.verticalPixelRatio;
              const x1 = z.x1 * scope.horizontalPixelRatio;
              const x2 = z.x2 * scope.horizontalPixelRatio;
              if (!isFinite(y1) || !isFinite(y2)) continue;
              ctx.fillStyle = z.fill;
              ctx.fillRect(x1, Math.min(y1, y2), Math.max(x2 - x1, 1),
                Math.abs(y2 - y1));
              ctx.strokeStyle = z.stroke;
              ctx.lineWidth = scope.horizontalPixelRatio;
              ctx.strokeRect(x1, Math.min(y1, y2), Math.max(x2 - x1, 1),
                Math.abs(y2 - y1));
            }
          });
        },
      },
    }];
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
    this.config = {
      enabled: true,
      families: { market_structure: true, liquidity: true, displacement: true,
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
      this.series.setMarkers([]);
      this._clearLines();
      this._primitive.setZones([]);
      try { this.chart.timeScale().applyOptions({}); } catch {}
      return;
    }
    const vis = this.filterVisible(asOfMs);
    const markers = [];
    const zones = [];
    const levels = [];
    for (const e of vis) {
      const p = e.payload || {};
      const time = Math.floor(Date.parse(e.event_time || e.confirmed_at) / 1000);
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

    // Zonen in Pixelkoordinaten umrechnen und zeichnen
    const ts = this.chart.timeScale();
    const zonesPx = zones.map((z) => {
      const t1 = Math.floor(Date.parse(z.e.event_time || z.e.confirmed_at) / 1000);
      const x1 = ts.logicalToCoordinate ? ts.logicalToCoordinate(t1) : null;
      return {
        y1: this.series.priceToCoordinate(z.top),
        y2: this.series.priceToCoordinate(z.bottom),
        x1: x1 != null ? x1 : 0,
        x2: ts.width ? ts.width() : 1000,
        fill: z.fill, stroke: z.stroke,
      };
    });
    this._primitive.setZones(zonesPx);
    try { this.chart.applyOptions({}); } catch {}   // Redraw erzwingen
    this._zones = zones;
  }

  _setMarkers(markers) {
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
      const t = Date.parse(e.event_time || e.confirmed_at) / 1000;
      const d = Math.abs(t - timeSec);
      if (d < bestD && d <= tolSec) { best = e; bestD = d; }
    }
    return best;
  }

  setConfig(cfg) { Object.assign(this.config, cfg); this.render(this._asOf); }
  setAsOf(asOfMs) { this._asOf = asOfMs; this.render(asOfMs); }
}

export { FAMILY_LABELS };

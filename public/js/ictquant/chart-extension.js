// ICT QUANT Chart Extension (AP-6.0 §3.1/§3.3)
// Haengt sich ueber den chartExtensions-Mechanismus an die BESTEHENDEN
// Wickline ChartView-Instanzen an. Keine eigene Chart-Engine, keine eigene
// Candle-Serie: nur Daten-Layer (Overlays aus dem Python-Backend).
import { chartExtensions, viewsSnapshot } from '../chart-view.js';
import { IctOverlayEngine } from './overlay-engine.js';
import { IctApiClient } from './api-client.js';
import * as LWC from '../../vendor/lightweight-charts.mjs';

const api = new IctApiClient();
let _mapPromise = null;

// --- AP-6 §5: ICT-Ein-/Ausblendsteuerung pro Chart-Zelle ----------------
// Zustand lebt PRO ChartView (view.__ict) — Mehrere Charts uebernehmen
// NICHT denselben Zustand. Daten werden nie geloescht: bei 'aus' rendert
// die Engine nur eine gefilterte/leere Menge, _lastEvents bleibt erhalten.
const ICT_GROUPS = {
  market_structure: ['Structure', 'BOS', 'MSS'],
  liquidity: ['EQH', 'EQL', 'LiquidityPool', 'LiquiditySweep', 'LiquidityReclaim', 'Touch'],
  displacement: ['Displacement', 'CISD'],
  liquidations: ['LiquidationLong', 'LiquidationShort'],
  fvg: ['FVG'],
  pd: ['DEALING_RANGE'],
  fractals: ['Fractal'],
};
const ICT_GROUP_LABELS = {
  market_structure: 'Market Structure (BOS/MSS)',
  liquidity: 'Liquidity (EQH/EQL, Sweeps)',
  displacement: 'Displacement / CISD',
  liquidations: 'Liquidationen (echte Liq-Cluster)',
  fvg: 'Fair Value Gaps',
  pd: 'Premium / Discount',
  fractals: 'Fractals',
};
function familyGroup(fam) {
  for (const [g, fams] of Object.entries(ICT_GROUPS)) if (fams.includes(fam)) return g;
  return null;   // unbekannte Familie: bleibt sichtbar (keine Daten verstecken)
}
function applyIctVisibility(ict) {
  if (ict.disposed) return;
  // Nativ: config.enabled + config.families der Engine (render() loescht
  // Marker/Preislinien/Zonen zuverlaessig, engine.events bleibt erhalten).
  ict.engine.config.enabled = ict.visible !== false;
  for (const g of Object.keys(ict.engine.config.families || {})) {
    ict.engine.config.families[g] = ict.groups[g] !== false;
  }
  // Daten ZUWEISEN (setEvents rendert mit den config-Filtern intern neu):
  // engine.events bleibt die Quelle, nichts wird geloescht.
  try { ict.engine.setEvents(ict._lastEvents || []); } catch { /* Serie evtl. nicht bereit */ }
  const btn = ict._ctlBtn;
  if (btn) {
    btn.classList.toggle('off', ict.visible === false);
    btn.textContent = ict.visible === false ? 'ICT aus' : 'ICT an';
  }
}

/** Symbol -> instrument_id aus der Python-Registry (§3.3, READ-ONLY). */
function instrumentMap() {
  if (!_mapPromise) {
    _mapPromise = api.get('/ict/instruments').then((d) => {
      const m = {};
      for (const i of d.instruments || []) m[String(i.symbol).toUpperCase()] = i;
      _mapError = null;   // Erfolg: alten Fehler verwerfen
      return m;
    }).catch((e) => {
      _mapError = api.lastError || e;   // traegt .status (401/403/0=Timeout)
      _mapPromise = null;   // spaeterer Versuch (z. B. nach Login) erlaubt
      return {};
    });
  }
  return _mapPromise;
}
let _mapError = null;

function rawSymbol(view) {
  // Wickline-Symbole koennen "EXCHANGE:SYMBOL" sein
  return String(view.state.symbol || '').split(':').pop().toUpperCase();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Minimaler DOM-Helfer (eigenstaendig — keine Abhaengigkeit zum Command Center). */
function el2(tag, attrs = {}, text = null, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') n.className = v; else n.setAttribute(k, v);
  }
  if (text != null) n.textContent = text;
  for (const c of children) n.append(c);
  return n;
}

/** Wartet bis die Wickline-Candles geladen sind (Reihenfolge-Garant:
 *  ERST echte Candles, dann Overlay-Positionierung). */
async function waitForCandles(view, timeoutMs) {
  const t0 = Date.now();
  while (!(view.bars && view.bars.length) && Date.now() - t0 < timeoutMs) {
    await sleep(250);
  }
  return !!(view.bars && view.bars.length);
}

async function loadOverlays(view, ict, force = false) {
  if (ict.disposed) return;
  const tf = String(view.state.tf || '5m');
  const key = `${rawSymbol(view)}|${tf}`;
  // onChange feuert auch waehrend load() — nur echte Kontextwechsel ODER
  // expliziter Refresh laden neu. Der Fit bleibt bei gleichem Kontext
  // ausgesetzt (prepareContext setzt _fitDone nur bei Kontextwechsel zurueck).
  if (!force && key === ict._loadKey && ict._loaded) return;
  ict._loadKey = key;
  ict._loaded = true;
  ict._loadGen = (ict._loadGen || 0) + 1;
  const gen = ict._loadGen;
  ict.sourceLabel = `[LOADING] ICT QUANT — ${rawSymbol(view)} ${tf}`;
  const map = await instrumentMap();
  if (ict.disposed || gen !== ict._loadGen) return;
  const info = map[rawSymbol(view)];
  if (!info) {
    // KEINE erfundenen Overlays — Status ehrlich unterscheiden
    ict._lastEvents = [];
    applyIctVisibility(ict);
    ict.sourceLabel = _mapError && [401, 403].includes(_mapError.status)
      ? '[ERROR] Nicht angemeldet — ICT-Overlays im Command Center anmelden'
      : (_mapError ? '[ERROR] ICT-Daten nicht erreichbar'
        : 'WICKLINE STANDALONE — kein ICT-Kontext');
    return;
  }
  ict.engine.prepareContext(key);
  ict.engine.tfSec = (view.tf && view.tf.sec) || 300;
  ict.instrument = info;
  try {
    const [ev, ov] = await Promise.all([
      api.get(`/ict/events?instrument_id=${info.instrument_id}&timeframe=${tf}`),
      api.get(`/ict/overlays?instrument_id=${info.instrument_id}&timeframe=${tf}&limit_per_family=2000`),
    ]);
    const mapped = (ov.overlays || []).map((o) => {
      let fam = o.overlay_type;
      const st = String(o.overlay_type || '').toLowerCase();
      if (o.source_table === 'liquidity_sweep_events') {
        fam = st.includes('touch') ? 'Touch'
          : (st.includes('reclaim') ? 'LiquidityReclaim'
            : (st.includes('sweep') ? 'LiquiditySweep' : 'Touch'));
      } else if (o.source_table === 'fractal_levels') {
        fam = 'Fractal';
      } else if (o.source_table === 'liquidity_pools') {
        fam = 'LiquidityPool';
      }
      return {
        event_id: o.id, event_family: fam,
        event_time: o.event_time, confirmed_at: o.confirmed_at,
        timeframe: o.timeframe, direction: o.direction,
        payload: {
          price: o.level_price, level: o.level_price,
          zone_high: o.end_price, zone_low: o.start_price,
          range_high: o.end_price, range_low: o.start_price,
          direction: o.direction, status: o.status,
          n_events: o.provenance ? o.provenance.n_events : undefined,
          long_volume: o.provenance ? o.provenance.long_volume : undefined,
          short_volume: o.provenance ? o.provenance.short_volume : undefined,
        },
        source_table: o.source_table,
        temporal_class: o.temporal_class,
      };
    });
    if (ict.disposed || gen !== ict._loadGen) return;
    // /ict/events und /ict/overlays ueberlappen familienspezifisch — ohne
    // Dedupe entstehen doppelte Marker/Zonen fuer dieselben Events.
    const seen = new Set();
    const merged = [...(ev.events || []), ...mapped].filter((x) => {
      const k = `${x.event_family}|${x.event_time}|${x.direction || ''}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    // Reihenfolge (Zielverhalten): ERST warten bis die Wickline-Candles
    // geladen sind, dann Zeitverschiebung, Events und Fit.
    const ready = await waitForCandles(view, 20000);
    if (ict.disposed || gen !== ict._loadGen) return;
    if (ready) {
      // load() setzt nach den Bars noch resetView() (springt rechts) —
      // erst danach positionieren, sonst wird der Fit ueberschrieben.
      await sleep(800);
      if (ict.disposed || gen !== ict._loadGen) return;
      ict.engine.setTimeShift((view.meta && view.meta.tzOffset) || 0);
    }
    ict._lastEvents = merged;
    applyIctVisibility(ict);
    if (!ict.engine.events.length) {
      ict.sourceLabel = `[EMPTY] Keine ICT-Events für ${rawSymbol(view)} ${tf}`;
    } else if (!ready) {
      // Candles fehlen weiterhin: Fit spaeter erneut versuchen (begrenzt).
      // Zeigt der Chart einen FEED-Fehler ehrlich als ERROR.
      const feedErr = view.feedStatus === 'error'
        || (view.q && view.q('.overlay.error') && !view.q('.overlay.error').hidden);
      ict.sourceLabel = feedErr
        ? '[ERROR] Candle-Datenquelle nicht erreichbar — keine ICT-Positionierung'
        : '[LOADING] Candles noch nicht bereit — Overlay-Fit folgt';
      ict._loaded = false;
      if ((ict._retry || 0) < 3) {
        ict._retry = (ict._retry || 0) + 1;
        setTimeout(() => loadOverlays(view, ict), 3000);
      }
    } else {
      ict._retry = 0;
      // Keine Auto-Sprung-Verifikation mehr (AP-6 Final): die Standard-
      // ansicht bleibt der aktuelle Marktbereich; fitViewportOnce meldet
      // nur den Status (READY/STALE) und bewegt die Ansicht NICHT.
      const res = ict.engine.fitViewportOnce();
      ict.engine._fitDone = true;
      ict.sourceLabel = res === 'stale'
        ? '[STALE] ICT-Daten enden vor dem Candle-Bereich — keine Ueberlappung'
        : (res === 'wait'
          ? `[LOADING] Candles noch nicht bereit — Overlay-Status folgt`
          : `[READY] ICT QUANT — ${rawSymbol(view)} ${tf}`);
    }
  } catch (e) {
    ict._loaded = false;   // Fehlerfall: erneuter Versuch erlaubt
    ict.sourceLabel = '[ERROR] ICT QUANT nicht erreichbar';
    ict._lastEvents = [];
    applyIctVisibility(ict);
  }
}

/** Eigene Styles injizieren: die Workspace-Seite (index.html) laedt
 *  ictquant.css NICHT — ohne diesen Block waeren die ICT-Schalter
 *  unformatiert und praktisch unsichtbar. Einmalig, eng begrenzt. */
function ensureCtlStyles() {
  if (document.getElementById('ict-cell-ctl-style')) return;
  const s = document.createElement('style');
  s.id = 'ict-cell-ctl-style';
  s.textContent = `
    .cell .ict-cell-ctl { position: absolute; top: 8px; right: 84px; z-index: 30;
      display: flex; align-items: center; gap: 4px; width: auto !important; }
    .cell .ict-cell-btn {
      font-size: 10px; font-weight: 700; letter-spacing: .6px; padding: 4px 10px;
      border-radius: 4px; cursor: pointer; white-space: nowrap;
      border: 1px solid rgba(0,255,200,.45); background: rgba(10,16,20,.88);
      color: #00FFC8;
    }
    .cell .ict-cell-btn:hover { background: rgba(0,255,200,.18); }
    .cell .ict-cell-btn.off { color: #6b7482; border-color: rgba(107,116,130,.4); }
    .cell .ict-cell-grp {
      position: absolute; top: 28px; right: 0; min-width: 215px;
      background: rgba(10,16,20,.97); border: 1px solid rgba(0,255,200,.3);
      border-radius: 6px; padding: 8px 10px; display: none; flex-direction: column; gap: 4px;
    }
    .cell .ict-cell-grp.open { display: flex; }
    .cell .ict-cell-grp label { display: flex; align-items: center; gap: 7px;
      font-size: 10.5px; color: #e6edf3; cursor: pointer; padding: 2px 0; }
    .cell .ict-cell-grp input[type="checkbox"] { accent-color: #00FFC8; }`;
  document.head.append(s);
}

function attach(view) {
  if (view.__ict) return;
  ensureCtlStyles();
  const markerApi = LWC.createSeriesMarkers(view.main, []);
  const engine = new IctOverlayEngine(view.chart, view.main, markerApi);
  const ict = { engine, markerApi, sourceLabel: 'WICKLINE STANDALONE',
    instrument: null, disposed: false,
    visible: true, groups: Object.fromEntries(Object.keys(ICT_GROUPS).map((g) => [g, true])),
    _lastEvents: [] };
  view.__ict = ict;

  // --- ICT-Steuerung in der Chart-Zelle (Hauptschalter + Gruppen) ---
  try {
    if (getComputedStyle(view.el).position === 'static') view.el.style.position = 'relative';
    const grpBox = el2('div', { class: 'ict-cell-grp' });
    for (const [g, label] of Object.entries(ICT_GROUP_LABELS)) {
      const cb = el2('input', { type: 'checkbox' });
      cb.checked = true;
      cb.addEventListener('change', () => { ict.groups[g] = cb.checked; applyIctVisibility(ict); });
      const lb = el2('label', {});
      lb.append(cb, document.createTextNode(label));
      grpBox.append(lb);
    }
    const grpBtn = el2('button', { class: 'ict-cell-btn', title: 'ICT-Overlay-Gruppen' }, 'Gruppen ▾');
    grpBtn.addEventListener('click', (e) => { e.stopPropagation(); grpBox.classList.toggle('open'); });
    const mBtn = el2('button', { class: 'ict-cell-btn', title: 'ICT-Overlays im Chart ein-/ausblenden' }, 'ICT an');
    mBtn.addEventListener('click', () => {
      ict.visible = ict.visible === false;
      applyIctVisibility(ict);
    });
    document.addEventListener('click', (e) => {
      if (!grpBox.contains(e.target) && e.target !== grpBtn) grpBox.classList.remove('open');
    });
    const ctl = el2('div', { class: 'ict-cell-ctl' }, null, [mBtn, grpBtn, grpBox]);
    view.el.append(ctl);
    ict._ctlBtn = mBtn;
    ict._ctl = ctl;
  } catch (e) { console.error('[ict] ctl', e); }
  // §1 Kriterium 6: Cleanup bei ChartView.destroy() — keine verwaisten
  // Marker/Hooks/Async-Calls nach dem Entfernen der ChartView.
  ict.cleanup = () => {
    ict.disposed = true;
    try { markerApi.setMarkers([]); } catch { /* Serie evtl. schon weg */ }
    try { if (ict._ctl) ict._ctl.remove(); } catch { /* egal */ }
  };
  // Expliziter Overlay-Refresh (gleicher Kontext): neu laden, KEIN neuer Fit
  ict.reload = () => loadOverlays(view, ict, true);

  loadOverlays(view, ict);

  // Klick auf Chart -> Event-Detail (falls ein Event am Zeitpunkt liegt)
  if (view.chart && view.chart.subscribeClick) {
    view.chart.subscribeClick(async (param) => {
      if (!param || !param.time || !engine.onEventClick) return;
      const ev = engine.eventAt(param.time);
      if (!ev) return;
      let detail = ev;
      try { detail = await api.get(`/ict/events/${ev.event_id}`); } catch { /* lokale Daten */ }
      engine.onEventClick(detail);
    });
  }

  // Bei Symbol-/Timeframe-Wechsel neu laden (bestehenden Hook wickeln).
  // Gedrosselt: onChange feuert auch waehrend load(); der Kontextschluessel
  // in loadOverlays verhindert Doppel-Ladungen.
  const prev = view.hooks.onChange;
  view.hooks.onChange = (...args) => {
    try { prev?.(...args); } catch (e) { /* Host-Hook prioritaet */ }
    // rebuildSeries() (Charttyp-/Volumen-Wechsel) ersetzt view.main:
    // Marker-API und Engine an die neue Serie umhaengen (kein toter Ref).
    if (view.main && engine.series && view.main !== engine.series) {
      try {
        ict.markerApi = LWC.createSeriesMarkers(view.main,
          engine._lastMarkers || []);
      } catch { ict.markerApi = null; }
      engine.rebind(view.main, ict.markerApi);
    }
    clearTimeout(ict._loadTimer);
    ict._loadTimer = setTimeout(() => loadOverlays(view, ict), 300);
  };
}

/** Registrierung beim Chart Manager (einmalig aufrufen). */
export function registerIctExtension() {
  chartExtensions.add(attach);
  // Auch BEREITS existierende ChartViews erfassen (Kriterium 4)
  for (const v of viewsSnapshot()) { try { attach(v); } catch (e) { console.error('[ict]', e); } }
  window.__ict_views = viewsSnapshot;   // Debug-/QA-Handle (Zustandspruefung)
  return attach;
}

export { api as ictApi };

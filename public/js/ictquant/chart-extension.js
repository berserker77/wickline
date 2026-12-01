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
    ict.engine.setEvents([]);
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
    ict.engine.setEvents(merged);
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
      // Verifikationsschleife: waehrend der Daten-Churn-Phase (setData/
      // resetView des Hosts) kann ein einzelner Fit verloren gehen —
      // anwenden, Read-Back pruefen, bis er HAELT (max. ~10s). Danach wird
      // die Ansicht nie wieder angefasst (manueller Pan/Zoom bleibt).
      let fitted = false;
      let stale = false;
      for (let k = 0; k < 20; k++) {
        const res = ict.engine.fitViewportOnce();
        if (res === 'stale') { stale = true; break; }
        if (res === 'fitted' && ict.engine.visibleRangeCount() > 0) {
          ict.engine._fitDone = true;
          fitted = true;
          break;
        }
        ict.engine._fitDone = false;   // nicht haelt -> erneut versuchen
        await sleep(500);
      }
      ict.engine._fitDone = true;
      ict.sourceLabel = stale
        ? '[STALE] ICT-Daten enden vor dem Candle-Bereich — keine Ueberlappung'
        : (fitted
          ? `[READY] ICT QUANT — ${rawSymbol(view)} ${tf}`
          : `[READY] ICT QUANT — ${rawSymbol(view)} ${tf} (Viewport nicht gesetzt)`);
    }
  } catch (e) {
    ict._loaded = false;   // Fehlerfall: erneuter Versuch erlaubt
    ict.sourceLabel = '[ERROR] ICT QUANT nicht erreichbar';
    ict.engine.setEvents([]);
  }
}

function attach(view) {
  if (view.__ict) return;
  const markerApi = LWC.createSeriesMarkers(view.main, []);
  const engine = new IctOverlayEngine(view.chart, view.main, markerApi);
  const ict = { engine, markerApi, sourceLabel: 'WICKLINE STANDALONE',
    instrument: null, disposed: false };
  view.__ict = ict;
  // §1 Kriterium 6: Cleanup bei ChartView.destroy() — keine verwaisten
  // Marker/Hooks/Async-Calls nach dem Entfernen der ChartView.
  ict.cleanup = () => {
    ict.disposed = true;
    try { markerApi.setMarkers([]); } catch { /* Serie evtl. schon weg */ }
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
    clearTimeout(ict._loadTimer);
    ict._loadTimer = setTimeout(() => loadOverlays(view, ict), 300);
  };
}

/** Registrierung beim Chart Manager (einmalig aufrufen). */
export function registerIctExtension() {
  chartExtensions.add(attach);
  // Auch BEREITS existierende ChartViews erfassen (Kriterium 4)
  for (const v of viewsSnapshot()) { try { attach(v); } catch (e) { console.error('[ict]', e); } }
  return attach;
}

export { api as ictApi };

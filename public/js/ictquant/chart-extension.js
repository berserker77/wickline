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
      return m;
    }).catch(() => ({}));
  }
  return _mapPromise;
}

function rawSymbol(view) {
  // Wickline-Symbole koennen "EXCHANGE:SYMBOL" sein
  return String(view.state.symbol || '').split(':').pop().toUpperCase();
}

async function loadOverlays(view, ict) {
  if (ict.disposed) return;
  const map = await instrumentMap();
  const info = map[rawSymbol(view)];
  if (!info) {
    // Instrument nicht im ICT-QUANT-Universum: KEINE erfundenen Overlays
    ict.engine.setEvents([]);
    ict.sourceLabel = 'WICKLINE STANDALONE — kein ICT-Kontext';
    return;
  }
  const tf = String(view.state.tf || '5m');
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
    ict.engine.setEvents([...(ev.events || []), ...mapped]);
    ict.sourceLabel = `ICT QUANT — ${rawSymbol(view)} ${tf}`;
  } catch (e) {
    ict.sourceLabel = 'ICT QUANT nicht erreichbar (Standortanzeige ehrlich)';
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

  // Bei Symbol-/Timeframe-Wechsel neu laden (bestehenden Hook wickeln)
  const prev = view.hooks.onChange;
  view.hooks.onChange = (...args) => {
    try { prev?.(...args); } catch (e) { /* Host-Hook prioritaet */ }
    loadOverlays(view, ict);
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

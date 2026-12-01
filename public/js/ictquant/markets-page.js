// Markets & Charts (AP-6.0 §3.1): verwendet den BESTEHENDEN Wickline
// Chart Manager (ChartView) — KEINE eigene LWC-Chart-Instanz, keine zweite
// Chart-Engine. ICT-Overlays haengen ueber die chartExtensions (§3.1) am
// nativen ChartView; Daten kommen ausschliesslich aus dem Python-Backend.
import { ChartView } from '../chart-view.js';
import { IctApiClient } from './api-client.js';
import { overlayMenu, eventDetailPanel } from './overlay-ui.js';

// Modulweite Referenz: bei Seitenwechseln entsteht ein NEUER Render-Closure
// — die alte ChartView muss ueber Modul-Scope erreichbar bleiben, sonst
// wird sie nie zerstoert (Zombie-Views, doppelte Feeds).
let _pageView = null;

export async function renderMarkets(root, api) {
  const client = api || new IctApiClient();
  root.innerHTML = `
    <div class="ict-pagehead">
      <div><h2>Charts</h2>
        <p class="ict-pagesub">Native Wickline-Charts mit ICT-Overlays. Der Chart nutzt die gesamte Fläche.</p></div>
    </div>
    <div class="ict-card">
      <h3>Markets &amp; Charts — Native Wickline Chart Manager</h3>
      <div class="ict-row ict-chart-toolbar">
        <label>Symbol <input id="ict-sym" value="BTCUSDT" class="ict-input"></label>
        <label>Timeframe <input id="ict-tf" value="5m" class="ict-input"></label>
        <button id="ict-apply" class="ict-btn">Laden</button>
        <span id="ict-chart-src" class="ict-src">Initialisiere Chart Manager…</span>
      </div>
      <div id="ict-chart-host" class="ict-chart-host"></div>
      <div class="ict-row">
        <div class="ict-card" id="ict-side">
          <h3>ICT Overlays</h3>
          <div id="ict-menu"></div>
          <h3>Temporal Replay (confirmed_at &le; T)</h3>
          <div id="ict-replay"></div>
        </div>
        <div class="ict-card">
          <h3>Event Detail</h3>
          <div id="ict-detail"><p class="ict-muted">Overlay im Chart anklicken.</p></div>
        </div>
      </div>
    </div>`;

  const host = root.querySelector('#ict-chart-host');
  const src = root.querySelector('#ict-chart-src');
  const detail = root.querySelector('#ict-detail');
  const menuBox = root.querySelector('#ict-menu');
  const replayBox = root.querySelector('#ict-replay');
  const symInput = root.querySelector('#ict-sym');
  const tfInput = root.querySelector('#ict-tf');

  let view = null;
  let engine = null;

  function renderReplay() {
    if (!engine) return;
    const times = engine.events.map((e) => Date.parse(e.confirmed_at))
      .filter((t) => isFinite(t)).sort((a, b) => a - b);
    if (!times.length) { replayBox.innerHTML = '<p class="ict-muted">Keine Events.</p>'; return; }
    const min = times[0]; const max = times[times.length - 1];
    replayBox.innerHTML = `
      <input type="range" id="ict-asof" min="${min}" max="${max}" value="${max}" step="60000" style="width:100%">
      <div class="ict-row"><span id="ict-asof-label">jetzt</span>
      <button id="ict-asof-now" class="ict-btn">Jetzt</button></div>
      <p class="ict-muted">Nur Events mit confirmed_at &le; T (Temporal Integrity).</p>`;
    const slider = replayBox.querySelector('#ict-asof');
    const label = replayBox.querySelector('#ict-asof-label');
    slider.addEventListener('input', () => {
      const T = Number(slider.value);
      engine.setAsOf(new Date(T).toISOString());
      label.textContent = new Date(T).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    });
    replayBox.querySelector('#ict-asof-now').addEventListener('click', () => {
      engine.setAsOf(null);
      slider.value = max;
      label.textContent = 'jetzt';
    });
  }

  function bindEngine() {
    // Die chart-extension haengt die Engine am ChartView (view.__ict)
    const wait = setInterval(() => {
      if (view && view.__ict && view.__ict.engine) {
        clearInterval(wait);
        engine = view.__ict.engine;
        window.__ict_engine = engine;   // Debug-Handle fuer E2E
        // §5: nur im sichtbaren Zeitfenster liegende Events als sichtbar
        // ausweisen; Quellenzeile folgt Zoom/Scroll.
        const updateSrc = () => {
          if (!engine) return;
          const total = engine.events.length;
          const visible = engine.visibleRangeCount();
          const zonen = (engine._zones || []).length;
          src.textContent = `${view.__ict.sourceLabel || '…'} — Events sichtbar: ${visible}/${total} · Zonen: ${zonen}`;
        };
        updateSrc();
        try { view.chart.timeScale().subscribeVisibleTimeRangeChange(updateSrc); } catch { /* egal */ }
        // Quellenzeile auch OHNE Viewport-Wechsel aktualisieren (Ladeende
        // [READY]/[STALE] muss sichtbar werden). Selbstbeendend.
        const labelTimer = setInterval(() => {
          if (!document.contains(src)) { clearInterval(labelTimer); return; }
          updateSrc();
        }, 1000);
        engine.onEventClick = (detailObj) => {
          detail.innerHTML = '';
          detail.append(eventDetailPanel(detailObj,
            (ev) => { engine.focusEvent(ev); }));
        };
        // § Status-Tokens: STALE ehrlich anzeigen (keine Ueberlappung) —
        // Ansicht wird dabei NICHT verschoben.
        engine.onViewportStatus = (state) => {
          if (state === 'STALE') {
            const times = engine.events.map((x) => engine._t(x)).filter(isFinite);
            const end = times.length
              ? new Date(Math.max(...times) * 1000).toISOString().slice(0, 16) : '?';
            src.textContent = `[STALE] ICT-Daten enden ${end} UTC — keine Ueberlappung mit den Candles`;
          }
        };
        menuBox.innerHTML = '';
        menuBox.append(overlayMenu(engine));
        renderReplay();
      }
    }, 200);
    setTimeout(() => clearInterval(wait), 15000);
  }

  // Wickline-Symbole tragen den Börsenpräfix ("BINANCE:BTCUSDT") — ohne
  // Präfix wuerde createFeed ein anderes Quellen-Register wählen.
  const fullSym = (raw) => {
    const s = (raw || 'BTCUSDT').toUpperCase().trim();
    return s.includes(':') ? s : 'BINANCE:' + s;
  };

  function createView() {
    // Vorherige ChartView (ggf. aus frueherem Render-Closure) zerstoeren:
    // Feeds, Timer, Hooks und Marker-Cleanup (ChartView.destroy) — keine
    // doppelte Chart-Initialisierung, keine Zombie-Views.
    const old = view || _pageView;
    if (old) {
      try { old.destroy(); } catch (e) { /* egal */ }
      try { old.el.remove(); } catch (e) { /* egal */ }
    }
    _pageView = null;
    // ChartView erwartet den Indikator-Settings-Dialog aus index.html —
    // minimal bereitstellen, falls diese Seite ihn nicht mitbringt.
    if (!document.getElementById('ind-settings')) {
      const dlg = document.createElement('div');
      dlg.id = 'ind-settings';
      dlg.hidden = true;
      document.body.append(dlg);
    }
    // NATIVER Chart Manager (§3.1): ChartView verwaltet die Chart-Instanz
    view = new ChartView(host, {
      symbol: fullSym(symInput.value),
      tf: tfInput.value.trim() || '5m',
    }, {});
    _pageView = view;
    // ROOT CAUSE der leeren Charts: Der ChartView-Konstruktor startet KEINEN
    // Feed. app.js ruft nach new ChartView(...) explizit v.load() auf
    // (createView). Ohne load() bleiben Hauptserie, Volume, EMA und RSI leer.
    view.load();
    window.__ict_view = view;   // Debug-Handle fuer E2E
    bindEngine();
  }

  root.querySelector('#ict-apply').addEventListener('click', () => {
    if (view && view.setSymbol && view.setTimeframe) {
      const same = view.state.symbol === fullSym(symInput.value)
        && view.state.tf === (tfInput.value.trim() || '5m');
      view.setSymbol(fullSym(symInput.value));
      view.setTimeframe(tfInput.value.trim() || '5m');
      // Gleiches Symbol/TF = expliziter Refresh: Overlays neu laden,
      // die Chart-Ansicht bleibt unangetastet (kein neuer Fit).
      if (same && view.__ict && view.__ict.reload) view.__ict.reload();
      src.textContent = 'Lade ICT-Kontext…';
      bindEngine();
    } else {
      createView();
    }
  });

  createView();
}

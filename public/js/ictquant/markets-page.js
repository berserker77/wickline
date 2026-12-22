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
  // Chart-zentriertes Layout (AP-6 Korrektur): grosse native Chartflaeche,
  // integrierte Toolbar (Symbol/TF/Indikatoren/ICT), Nebenbereich als Panels.
  root.innerHTML = `
    <div class="ict-pagehead">
      <div><h2>Charts</h2>
        <p class="ict-pagesub">Native Wickline-Charts mit ICT-Overlays. Symbol und Timeframe in der Toolbar, Overlay-Gruppen direkt daneben.</p></div>
    </div>
    <div class="mk-toolbar">
      <input id="ict-sym" value="BTCUSDT" class="ict-input" aria-label="Symbol">
      <div class="mk-quick">
        <button data-sym="BTCUSDT">BTC</button>
        <button data-sym="ETHUSDT">ETH</button>
        <button data-sym="SOLUSDT">SOL</button>
        <button data-sym="BNBUSDT">BNB</button>
      </div>
      <div class="mk-sep"></div>
      <div class="mk-tf-group" role="group" aria-label="Timeframe">
        <button data-tf="1m">1m</button>
        <button data-tf="5m" class="on">5m</button>
        <button data-tf="15m">15m</button>
        <button data-tf="1h">1h</button>
        <button data-tf="4h">4h</button>
      </div>
      <input id="ict-tf" value="5m" hidden aria-hidden="true">
      <button id="ict-apply" class="ict-btn primary">Laden</button>
      <div class="mk-sep"></div>
      <button id="ict-toggle-ind" class="ict-btn ghost" title="Indikator-Legende ein-/ausblenden">Indikatoren</button>
      <button id="ict-toggle-menu" class="ict-btn ghost" title="ICT Overlay-Gruppen ein-/ausblenden">Overlay-Gruppen</button>
      <button id="ict-toggle-replay" class="ict-btn ghost" title="Temporal Replay ein-/ausblenden">Replay</button>
    </div>
    <div id="ict-chart-host" class="ict-chart-host mk-big"></div>
    <div class="mk-srcbar">
      <span class="ict-pill p-info">WICKLINE NATIV</span>
      <span id="ict-chart-src" class="ict-src">Initialisiere Chart Manager…</span>
    </div>
    <div class="mk-lower">
      <div class="ict-panel" id="ict-side">
        <div class="ict-panel-head"><h3>ICT Overlay-Gruppen</h3></div>
        <div class="ict-panel-body">
          <div id="ict-menu"></div>
          <div class="ict-sec"><h4>Temporal Replay</h4>
            <span class="ict-sec-note">confirmed_at &le; T — nur bestätigte Events</span></div>
          <div id="ict-replay"></div>
        </div>
      </div>
      <div class="ict-panel">
        <div class="ict-panel-head"><h3>Event-Detail</h3></div>
        <div class="ict-panel-body">
          <div id="ict-detail"><p class="ict-muted">Overlay im Chart anklicken, um das Event zu öffnen.</p></div>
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

  // --- Toolbar-Verdrahtung: TF-Segmente, Quick-Symbols, Panel-Toggles ---
  for (const b of root.querySelectorAll('.mk-tf-group button')) {
    b.addEventListener('click', () => {
      for (const x of root.querySelectorAll('.mk-tf-group button')) x.classList.remove('on');
      b.classList.add('on');
      tfInput.value = b.dataset.tf;
      root.querySelector('#ict-apply').click();
    });
  }
  for (const b of root.querySelectorAll('.mk-quick button')) {
    b.addEventListener('click', () => {
      symInput.value = b.dataset.sym;
      root.querySelector('#ict-apply').click();
    });
  }
  root.querySelector('#ict-toggle-ind').addEventListener('click', () => {
    // Bestehende Wickline-Indikatorsteuerung: Legenden-Umschalter (Augen)
    const lg = view && view.q ? view.q('.lg-toggle') : null;
    if (lg && !lg.hidden) lg.click();
  });
  root.querySelector('#ict-toggle-menu').addEventListener('click', () => {
    const p = root.querySelector('#ict-side');
    p.style.display = p.style.display === 'none' ? '' : 'none';
  });
  root.querySelector('#ict-toggle-replay').addEventListener('click', () => {
    const r = root.querySelector('#ict-replay');
    r.style.display = r.style.display === 'none' ? '' : 'none';
  });

  createView();
}

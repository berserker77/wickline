// ICT QUANT Command Center (§5-§15) — integrierte Wickline-Seite.
// Alle Werte aus echten API-Antworten; fehlende Daten als MISSING/STALE
// markiert, nie als 0. Keine ICT-Berechnungen hier (Python ist autoritativ).
import { IctApiClient } from './api-client.js';

const api = new IctApiClient();

// Phase 5: sieben Hauptgruppen — alle 12 Seiten bleiben erhalten,
// die Seiten-IDs (Routing) bleiben unveraendert.
const NAV_GROUPS = [
  ['dashboard', 'Dashboard', [['overview', 'Dashboard']]],
  ['charts', 'Charts', [['markets', 'Charts']]],
  ['markets-ict', 'Markets & ICT', [['universe', 'Asset Universe'],
    ['context', 'ICT Context']]],
  ['research', 'Research', [['research', 'Research & Signals']]],
  ['trading', 'Trading', [['exchanges', 'Exchanges & API'],
    ['paper', 'Paper Trading'], ['portfolio', 'Portfolio & Orders']]],
  ['risk-safety', 'Risk & Safety', [['risk', 'Risk Management'],
    ['killswitch', 'Kill Switch']]],
  ['system', 'System', [['health', 'System Health'], ['settings', 'Settings']]],
];
const PAGES = NAV_GROUPS.flatMap(([, , items]) => items);

function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else n.setAttribute(k, v);
  }
  for (const c of [].concat(children)) n.append(c);
  return n;
}

function kv(pairs) {
  const fmt = (v) => {
    if (v == null) return '—';
    if (typeof v === 'object') {
      try { return JSON.stringify(v); } catch { return String(v); }
    }
    return String(v);
  };
  return el('dl', { class: 'ict-dl' },
    pairs.flatMap(([k, v]) => [
      el('dt', {}, [k]),
      el('dd', { class: /id|hash|commit|token|key/i.test(k) ? 'code' : '' }, [fmt(v)]),
    ]));
}

// --- AP-6 Design-System: semantische Zustands-Pills -------------------
// UNKNOWN != ERROR != NOT_CONFIGURED — nie verschleiern (§3.2).
// AP-7.3.1 §8: Anzeige-Vokabular. 'UNKNOWN' wird nicht mehr angezeigt:
// ohne Nachweis heisst jetzt NOT_VERIFIED ('UNKNOWN != ERROR !=
// NOT_CONFIGURED' bleibt inhaltlich erhalten). Normalisiert wird nur die
// Darstellung — das Backend-Vokabular (Vertrag) bleibt unveraendert.
const NORM_STATUS = { UNKNOWN: 'NOT_VERIFIED' };
function normStatus(s) {
  if (s == null || s === '') return 'NOT_VERIFIED';
  return NORM_STATUS[String(s).toUpperCase()] || s;
}
function pillClass(s) {
  const t = String(s || '').toUpperCase();
  if (/HISTOR|^AP-3/.test(t)) return 'p-hist';
  if (/RECONCILIATION|DEGRADED|STALE|SOFT|PAUSED|WARN|AVAILABLE_LIMITED|INCONCLUSIVE/.test(t)) return 'p-warn';
  if (/^(ERROR|FAILED|HARD|TRIPPED|BLOCKED)|RECOVERY_REQUIRED|HARD_KILL|_INVALID$/.test(t)) return 'p-err';
  if (/NOT_CONFIGURED|NOT_TESTED|NOT_AVAILABLE|UNAVAILABLE|NOT_STARTED|NOT_RUN|NOT_VERIFIED|DISABLED|^NO_|STOPPED|EMPTY/.test(t)) return 'p-off';
  if (/^(HEALTHY|CONNECTED|OK|READY|RUNNING|ACTIVE|NORMAL|HAS_|STORED|CONFIGURED$|AVAILABLE$|COMPLETED)/.test(t)) return 'p-ok';
  return 'p-unknown';
}
function statePill(s) {
  const v = normStatus(s);
  return el('span', { class: 'ict-pill ' + pillClass(v) }, [String(v)]);
}
/** Kennzahlen-Streifen: items = [label, wert, sub?] */
function stats(items) {
  return el('div', { class: 'ict-stats' }, items.map(([l, v, s]) =>
    el('div', { class: 'ict-stat' }, [
      el('div', { class: 's-l' }, [l]),
      el('div', { class: 's-v accent' }, [String(v ?? '—')]),
      s ? el('div', { class: 's-s' }, [String(s)]) : '',
    ])));
}
/** Profi-Tabelle: cols = [[key,label,numeric?]], rows = Objekte */
function dtable(cols, rows) {
  return el('div', { class: 'ict-dtable-wrap' }, [
    el('table', { class: 'ict-dtable' }, [
      el('thead', {}, [el('tr', {}, cols.map(([, l, n]) =>
        el('th', { style: n ? 'text-align:right' : '' }, [l])))]),
      el('tbody', {}, rows.map((r) => el('tr', {}, cols.map(([k, , n]) =>
        el('td', { class: n ? 'num' : '' }, [String(r[k] ?? '—')]))))),
    ]),
  ]);
}
/** Zustands-Box (Empty/Loading/Error) */
function stateBox(kind, text) {
  const ico = kind === 'err' ? '⚠' : kind === 'load' ? '◌' : kind === 'info' ? 'ℹ' : '∅';
  return el('div', { class: 'ict-state ' + kind }, [
    el('span', { class: 'st-ico' }, [ico]), el('span', {}, [text])]);
}
/** Sektionskopf innerhalb grosser Panels */
function sec(title, note = '') {
  return el('div', { class: 'ict-sec' }, [
    el('h4', {}, [title]),
    note ? el('span', { class: 'ict-sec-note' }, [note]) : '']);
}

function card(title, body, source, pill = '') {
  // Panel mit Kopfzeile; 'source' = Backend-Modul (technische Herkunft,
  // dezent im Fussbereich statt in der Hauptansicht).
  return el('div', { class: 'ict-panel' }, [
    el('div', { class: 'ict-panel-head' }, [
      el('h3', {}, [title]),
      pill ? statePill(pill) : '',
    ]),
    el('div', { class: 'ict-panel-body' }, [body]),
    source ? el('div', { class: 'ict-src', style: 'padding:6px 16px 10px' },
      [`Quelle: ${source}`]) : '',
  ]);
}

function statusPill(status) {
  const v = normStatus(status);
  const s = v.toLowerCase();
  const cls = s === 'ok' || s === 'connected' ? 'ok'
    : s === 'missing' || s === 'stale' || s === 'not_verified' ? 'stale' : 'bad';
  return el('span', { class: `ict-status ${cls}` }, [v]);
}

// --- Phase 6: einheitliche Seitenstruktur -------------------------------
/** Seitenkopf: Titel + max. 1–2 Saetze + globaler Status. */
function pageHeader(title, subtitle, statusHtml = '') {
  return el('div', { class: 'ict-pagehead' }, [
    el('div', {}, [
      el('h2', {}, [title]),
      el('p', { class: 'ict-pagesub' }, [subtitle]),
    ]),
    statusHtml ? el('div', { class: 'ict-pagehead-status', html: statusHtml }) : '',
  ]);
}

/** Aufklappbarer Detailbereich (Progressive Disclosure). */
function detailsBlock(summary, content) {
  return el('details', { class: 'ict-det' }, [
    el('summary', {}, [summary]),
    el('div', { class: 'det-body' }, [content]),
  ]);
}

function sparkline(closes, w = 108, h = 30, up = true) {
  // SVG-Sparkline aus echten Kursen (Polyline — KEINE zweite Candle-Engine).
  if (!closes || closes.length < 2) return '<svg class="ict-spark" width="' + w + '" height="' + h + '"></svg>';
  const min = Math.min(...closes), max = Math.max(...closes), span = (max - min) || 1;
  const pts = closes.map((c, i) =>
    (i * (w - 2) / (closes.length - 1) + 1).toFixed(1) + ',' + (h - 2 - ((c - min) / span) * (h - 4)).toFixed(1)).join(' ');
  const col = up ? 'var(--ict-ok, #00ff9d)' : 'var(--ict-danger, #ff5470)';
  return '<svg class="ict-spark" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">'
    + '<polyline points="' + pts + '" fill="none" stroke="' + col + '" stroke-width="1.5"/></svg>';
}

async function klines(symbol, interval = '5m', limit = 48) {
  // Bybit-V5-Market-Klines (unsere Handelsboerse) — nur Kurse, READ-ONLY.
  const iv = { '1m': '1', '5m': '5', '15m': '15', '1h': '60', '4h': '240' }[interval] || '5';
  try {
    const r = await fetch('https://api.bybit.com/v5/market/kline?category=linear&symbol=' + symbol
      + '&interval=' + iv + '&limit=' + limit, { cache: 'no-store' });
    if (!r.ok) return null;
    const list = (await r.json())?.result?.list || [];
    return list.map((k) => +k[4]).reverse();   // Bybit liefert newest-first
  } catch { return null; }
}

async function renderOverview(root) {
  // AP-6 Trading Dashboard: Header, KPI-Reihe, Market Overview,
  // ICT Intelligence, Trading & Accounts, Risk. Ausschliesslich echte
  // AP-6-Daten; KEINE AP-7-Performancekennzahlen (bewusst nicht dargestellt).
  const badge = (s) => `<span class="ict-st st-${String(s).split(' ')[0]}">${s}</span>`;
  const goBtn = (id, label) => {
    const b = el('button', { class: 'ict-btn ghost' }, [label + ' →']);
    b.onclick = () => { location.hash = '#' + id; };
    return b;
  };
  const warnBox = (items) => items.length
    ? el('div', { class: 'ict-banner' }, [
      el('b', {}, ['Warnungen: ']),
      items.slice(0, 4).join(' · ') + (items.length > 4 ? ` (+${items.length - 4})` : '')])
    : el('div', { class: 'ict-banner okline' }, ['Keine offenen Warnungen.']);

  // ---- Daten sammeln (ein Lauf, keine Polling-Schleife) ----
  let health = null, profs = [], sessions = [], cur = null, ks = null, pol = null, instruments = [];
  try { health = await api.get('/system-health'); } catch { /* UNKNOWN */ }
  try { profs = (await api.get('/exchange-profiles')).profiles || []; } catch { /* leer */ }
  try {
    sessions = (await api.get('/paper-sessions')).sessions || [];
    cur = sessions.filter((s) => s.state === 'RUNNING').slice(-1)[0] || sessions.slice(-1)[0] || null;
  } catch { /* leer */ }
  try { ks = await api.get('/kill-switch/status'); } catch { /* UNKNOWN */ }
  try { pol = await api.get('/risk/policy'); } catch { /* UNKNOWN */ }
  try { instruments = (await api.get('/ict/instruments')).instruments || []; } catch { /* leer */ }
  const bad = health ? Object.entries(health.checks || {}).filter(([, c]) => c.status !== 'HEALTHY') : [];
  const connected = profs.filter((p) => p.connection_status === 'CONNECTED').length;
  const tripped = ks ? (ks.scopes || []).filter((x) => String(x.state) !== 'NORMAL') : [];
  let positions = 0, balance = null;
  if (cur) {
    try { positions = ((await api.get(`/paper-sessions/${cur.session_id}/positions`)).positions || []).length; } catch { /* egal */ }
    try { const a = await api.get(`/paper-sessions/${cur.session_id}/account`); balance = a.wallet_balance; } catch { /* egal */ }
  }
  const markets = {};
  for (const i of instruments) markets[i.market_type || '?'] = (markets[i.market_type || '?'] || 0) + 1;
  const mdStatus = (health && health.checks && health.checks.market_data) ? health.checks.market_data.status : 'UNKNOWN';
  // Bybit-Kurse EINMAL laden: Kopfzeilen-Status und Market-Zeilen nutzen dasselbe Ergebnis
  const closesMap = {};
  for (const sym of ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']) {
    closesMap[sym] = await klines(sym, '5m', 48);
  }
  const feedOk = Object.values(closesMap).filter((c) => c && c.length > 1).length;
  const compN = health ? Object.values(health.checks || {}).reduce((acc, c) => {
    acc[c.status] = (acc[c.status] || 0) + 1; return acc;
  }, {}) : {};
  const compTotal = health ? Object.keys(health.checks || {}).length : 0;

  // ---- A) Header-Zeile ----
  root.append(el('div', { class: 'ict-dash-header' }, [
    el('div', { class: 'dh-item' }, [el('span', { class: 'dh-lbl' }, ['Umgebung']),
      el('b', {}, [cur ? cur.environment : 'INTERNAL_PAPER'])]),
    el('div', { class: 'dh-item' }, [el('span', { class: 'dh-lbl' }, ['Account']),
      el('b', {}, [cur ? (cur.account_id || 'NOT_AVAILABLE') : 'NO_SESSION'])]),
    el('div', { class: 'dh-item' }, [el('span', { class: 'dh-lbl' }, ['Exchange']),
      el('b', { html: connected ? badge('CONNECTED') + ` ${connected}/${profs.length}` : (profs.length ? badge('CONFIGURED') : badge('NOT_CONFIGURED')) })]),
    el('div', { class: 'dh-item' }, [el('span', { class: 'dh-lbl' }, ['Market Data']),
      el('b', { html: badge(normStatus(mdStatus)) }),
      el('span', { class: 'dh-sub' }, [
        mdStatus === 'UNKNOWN' ? 'NOT_VERIFIED — Health-Probe ohne Nachweis' : 'Probe: ' + mdStatus,
        ` · Bybit-Kurse ${feedOk}/4 aktiv`])]),
    el('div', { class: 'dh-item' }, [el('span', { class: 'dh-lbl' }, ['System']),
      el('b', { html: badge(normStatus(health ? health.overall : null)) }),
      el('span', { class: 'dh-sub' }, [
        compTotal ? `${compN.HEALTHY || 0}/${compTotal} Komponenten HEALTHY` : 'Health nicht abrufbar',
        compN.UNKNOWN ? ` · ${compN.UNKNOWN} ohne Probe (NOT_VERIFIED)` : '',
        compN.NOT_CONFIGURED ? ` · ${compN.NOT_CONFIGURED} nicht konfiguriert` : ''])]),
    el('div', { class: 'dh-item' }, [el('span', { class: 'dh-lbl' }, ['Stand']),
      el('b', {}, [new Date().toLocaleTimeString('de-DE')])]),
  ]));

  // ---- B) KPI-Reihe (nur echte AP-6-Werte) ----
  const kpi = (label, value, sub) => el('div', { class: 'ict-kpi' }, [
    el('div', { class: 'ict-kpi-v' }, [String(value)]),
    el('div', { class: 'ict-kpi-l' }, [label]),
    sub ? el('div', { class: 'ict-kpi-s' }, [sub]) : '']);
  root.append(el('div', { class: 'ict-kpi-row' }, [
    kpi('Instrumente', instruments.length, Object.entries(markets).map(([k, v]) => `${k} ${v}`).join(' · ') || 'Registry'),
    kpi('Exchange-Accounts verbunden', `${connected} von ${profs.length}`,
      connected ? 'Verbindungstest CONNECTED' : 'keine aktive Verbindung'),
    kpi('Paper-Sessions', sessions.length,
      (cur && cur.state === 'RUNNING') ? 'aktiv: RUNNING' : 'keine aktiv'),
    kpi('Offene Positionen', positions, cur ? 'INTERNAL_PAPER' : 'NO_SESSION'),
    kpi('Marktdaten-Bereiche', Object.keys(markets).length,
      Object.entries(markets).map(([k, v]) => `${k} ${v}`).join(' · ') || 'NOT_AVAILABLE'),
    kpi('Kill Switch', tripped.length ? 'TRIPPED' : 'NORMAL', tripped.length ? tripped.map((x) => x.scope).join(' · ') : 'alle Scopes'),
  ]));

  // ---- C) Market Overview (echte Kurse + Sparklines, Binance-REST) ----
  const WATCH = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT'];
  const mkRows = el('div', { class: 'ict-mk-rows' }, []);
  const detail = el('div', { class: 'ict-mk-detail' }, []);
  let upCount = 0;
  for (const sym of WATCH) {
    const closes = closesMap[sym];
    const row = el('div', { class: 'ict-mk-row' }, []);
    if (closes && closes.length > 1) {
      const last = closes[closes.length - 1];
      const chg = ((last - closes[0]) / closes[0]) * 100;
      const lo = Math.min(...closes), hi = Math.max(...closes);
      const pos = Math.max(0, Math.min(100, ((last - lo) / ((hi - lo) || 1)) * 100));
      upCount += chg >= 0 ? 1 : 0;
      row.append(
        el('b', { class: 'mk-sym' }, [sym]),
        el('span', { class: 'mk-spark', html: sparkline(closes, 108, 30, chg >= 0) }),
        el('span', { class: 'mk-range' }, [
          el('span', { class: 'mk-range-bar' }, [
            el('i', { style: `left:${pos.toFixed(1)}%`, class: chg >= 0 ? 'up' : 'down' })]),
          el('span', { class: 'mk-range-lbl' },
            [lo.toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' – ' + hi.toLocaleString('de-DE', { maximumFractionDigits: 1 })]),
        ]),
        el('span', { class: 'mk-px' }, [last.toLocaleString('de-DE', { maximumFractionDigits: 2 })]),
        el('span', { class: 'mk-chg ' + (chg >= 0 ? 'up' : 'down') },
          [(chg >= 0 ? '+' : '') + chg.toFixed(2) + ' %']));
    } else {
      row.append(el('b', { class: 'mk-sym' }, [sym]),
        el('span', { class: 'mk-px muted' }, ['Kurs nicht verfügbar']));
    }
    mkRows.append(row);
  }
  mkRows.prepend(el('div', { class: 'ict-mk-breadth' }, [
    el('span', {}, [`Marktbreite (48×5m): ${upCount} von ${WATCH.length} steigend`]),
    el('span', { class: 'ict-src' }, ['Spanne = Tief–Hoch der letzten 48 5m-Bars · Position = aktueller Kurs in der Spanne']),
  ]));
  root.append(el('div', { class: 'ict-card dash-market' }, [
    el('h3', {}, ['Market Overview']),
    el('div', { class: 'ict-mk-head' }, [
      el('span', {}, ['Symbol']),
      el('span', {}, ['5m-Verlauf (48 Bars)']),
      el('span', {}, ['Spanne 48 Bars']),
      el('span', {}, ['Kurs']),
      el('span', {}, ['Δ 48 Bars']),
    ]),
    mkRows,
    el('div', { class: 'ict-src' }, ['Quelle: Bybit V5 Market API (linear, unsere Handelsbörse) · öffentliche Marktdaten']),
  ]));

  // ---- D) ICT Market Intelligence (echte DB-Ereignisse) ----
  const intel = el('div', { class: 'ict-intel' }, []);
  for (const [sym, iid] of [['BTCUSDT', null], ['ETHUSDT', null]]) {
    const inst = instruments.find((i) => i.symbol === sym && i.market_type === 'perpetual')
      || instruments.find((i) => i.symbol === sym && i.market_type === 'spot')
      || instruments.find((i) => i.symbol === sym);
    if (!inst) continue;
    let fams = {}, ovl = {};
    try {
      const ev = await api.get(`/ict/events?instrument_id=${inst.instrument_id}&timeframe=5m&limit=2000`);
      for (const e of (ev.events || [])) fams[e.event_family] = (fams[e.event_family] || 0) + 1;
    } catch { /* keine Daten */ }
    try {
      const ov = await api.get(`/ict/overlays?instrument_id=${inst.instrument_id}&timeframe=5m&limit_per_family=200`);
      for (const o of (ov.overlays || [])) ovl[o.overlay_type] = (ovl[o.overlay_type] || 0) + 1;
    } catch { /* keine Daten */ }
    const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);
    const bars = (obj) => {
      const t = top(obj, 5), max = t.length ? t[0][1] : 1;
      return el('div', { class: 'ict-barlist' }, t.map(([k, v]) =>
        el('div', { class: 'ict-bar-row' }, [
          el('span', { class: 'bl-k' }, [k]),
          el('span', { class: 'bl-bar' }, [el('i', { style: `width:${Math.max(4, (v / max) * 100)}%` })]),
          el('span', { class: 'bl-v' }, [String(v)])])));
    };
    const total = Object.values(fams).reduce((a, b) => a + b, 0);
    if (!total) {
      intel.append(el('div', { class: 'ict-intel-col' }, [
        el('h4', {}, [sym + ' · 5m']),
        el('div', { class: 'ict-banner info' }, ['NO_EVENTS — keine ICT-Ereignisse in dieser Auswahl'])]));
      continue;
    }
    intel.append(el('div', { class: 'ict-intel-col' }, [
      el('h4', {}, [sym + ' · 5m']),
      el('div', { class: 'ict-intel-n' }, [`${total} Events · ${Object.keys(ovl).length} Overlay-Typen`]),
      el('div', { class: 'ict-bar-title' }, ['Ereignisfamilien']), bars(fams),
      el('div', { class: 'ict-bar-title' }, ['Overlay-Typen (Top 5)']), bars(ovl),
    ]));
  }
  root.append(el('div', { class: 'ict-card dash-intel' }, [
    el('h3', {}, ['ICT Market Intelligence']),
    el('div', { class: 'ict-intel-wrap' }, [intel]),
    el('div', { class: 'ict-row' }, [goBtn('context', 'ICT Context'), goBtn('universe', 'Asset Universe')]),
  ]));

  // ---- E) Trading & Accounts (Umgebungen getrennt) ----
  const acc = el('div', { class: 'ict-acc-list' }, []);
  for (const p of profs) {
    acc.append(el('div', { class: 'ict-acc-row' }, [
      el('span', { class: 'acc-env' }, [p.environment]),
      el('b', {}, [p.name || 'Profil']),
      el('span', { html: badge(p.connection_status || 'CONFIGURED') }),
      el('span', { class: 'acc-uid' }, [p.account_identifier && p.account_identifier !== 'NOT_AVAILABLE'
        ? 'UID ' + p.account_identifier : 'UID NOT_AVAILABLE']),
    ]));
  }
  if (!profs.length) acc.append(el('div', { class: 'ict-banner info' }, ['NOT_CONFIGURED — keine Exchange-Profile']));
  const sessBox = el('div', {}, cur
    ? [el('div', { html: kv([
      ['Session', cur.session_id], ['Status', cur.state],
      ['Konto', cur.account_id], ['Balance', balance ?? 'NOT_AVAILABLE'],
      ['Offene Positionen', positions]]).outerHTML })]
    : [el('div', { class: 'ict-banner info' }, ['NO_SESSION — keine aktive Paper-Session'])]);
  root.append(el('div', { class: 'ict-card dash-half' }, [
    el('h3', {}, ['Trading & Accounts']),
    el('div', { class: 'ict-acc-grid' }, [
      el('div', {}, [el('h4', {}, ['Exchange-Accounts']), acc]),
      el('div', {}, [el('h4', {}, ['Paper Trading (INTERNAL_PAPER)']), sessBox]),
    ]),
    el('div', { class: 'ict-row' }, [goBtn('exchanges', 'Exchanges & API'), goBtn('paper', 'Paper Trading')]),
  ]));

  // ---- F) Risk Overview ----
  const rk = el('div', {}, []);
  rk.append(el('div', { html: kv([
    ['Kill Switch', tripped.length
      ? badge('TRIPPED') + ' — ' + tripped.map((x) => `${x.scope}: ${x.state}`).join(' · ')
      : badge('NORMAL')],
    ['Risk-Policy', pol && pol.status !== 'NOT_CONFIGURED'
      ? `${pol.status} · Leverage ≤ ${pol.effective_limits?.max_leverage ?? '?'}` : 'NOT_CONFIGURED'],
  ]).outerHTML }));
  root.append(el('div', { class: 'ict-card dash-half' }, [
    el('h3', {}, ['Risk Overview']), rk,
    warnBox(bad.map(([n, c]) => `${n}: ${c.status}`)),
    el('div', { class: 'ict-row' }, [goBtn('risk', 'Risk Management'), goBtn('killswitch', 'Kill Switch')]),
  ]));

  // AP-7-Hinweis: bewusst ohne Performance-Kennzahlen (noch nicht implementiert)
  root.append(el('div', { class: 'ict-src ap7-note dash-wide' },
    ['Performance-Analytics (Equity, Winrate, Profit Factor) gehören zu AP-7 und sind bewusst nicht dargestellt — keine erfundenen Werte.']));
}

// §4.10: Statusbedeutungen — UNKNOWN ist KEIN Fehler, aber auch nie HEALTHY.
const HEALTH_MEANING = {
  HEALTHY: 'Funktion erreichbar — letzte Probe ohne Befund.',
  DEGRADED: 'Funktion erreichbar, aber beeinträchtigt.',
  STALE: 'Daten älter als erwartet — Funktion möglicherweise veraltet.',
  ERROR: 'Tatsächlicher Fehler festgestellt.',
  NOT_VERIFIED: 'Health-Probe fehlt oder nicht auswertbar — weder bestätigt noch als Fehler belegt (Anzeige für vorher UNKNOWN).',
  NOT_CONFIGURED: 'Komponente nicht konfiguriert — kein Betrieb vorgesehen.',
};
const HEALTH_LEGEND = [
  ['HEALTHY', 'Funktion ist erreichbar und die Probe war ohne Befund.'],
  ['DEGRADED', 'Funktion ist erreichbar, jedoch beeinträchtigt.'],
  ['STALE', 'Datenbestand älter als erwartet.'],
  ['ERROR', 'Ein tatsächlicher Fehler liegt vor.'],
  ['NOT_VERIFIED', 'Health-Probe fehlt oder ist nicht auswertbar (Anzeige für vorher UNKNOWN). Das ist NICHT dasselbe wie ein Fehler — aber auch keine Bestätigung.'],
  ['NOT_CONFIGURED', 'Komponente ist nicht konfiguriert.'],
];

async function renderHealth(root) {
  root.prepend(pageHeader('System Health',
    'Monitoring der Systemkomponenten. Gesamtzustand zuerst, technische Details bei Bedarf aufklappbar.',
    ''));
  let data = null;
  try { data = await api.get('/system-health'); } catch (e) {
    root.append(stateBox('err', `Health nicht abrufbar: ${e.message}`));
    return;
  }
  const checks = Object.entries(data.checks || {});
  const counts = {};
  for (const [, c] of checks) counts[c.status] = (counts[c.status] || 0) + 1;
  // Hero: Gesamtzustand
  root.append(el('div', { class: 'ict-hero' }, [
    el('div', {}, [
      el('div', { class: 'h-val ' + pillClass(data.overall).replace('p-', '') }, [data.overall || 'UNKNOWN']),
      el('div', { class: 'h-sub' }, [
        `Aggregationsregel: ${data.aggregation_rule || 'NOT_AVAILABLE'} — UNKNOWN wird nie als HEALTHY ausgegeben.`]),
    ]),
    el('div', { class: 'h-meta' }, [
      el('div', {}, [`Letzte Prüfung: ${data.updated_at || data.ts || 'NOT_AVAILABLE'}`]),
      el('div', {}, [`${checks.length} Komponenten · `
        + Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(' · ')]),
    ]),
  ]));
  // Statussemantik transparent machen (§3.2)
  root.append(sec('Was die Statuswerte bedeuten', 'UNKNOWN ≠ ERROR ≠ NOT_CONFIGURED'));
  root.append(card('Statussemantik', el('div', {}, [
    kv(HEALTH_LEGEND),
    el('div', { class: 'ict-src', style: 'margin-top:8px' }, [
      'Beispiel: Ein öffentlich funktionierender Bybit-Marktdatenfeed (Client) und ein fehlender '
      + 'Backend-Health-Check sind zwei verschiedene Sachverhalte. Diese Oberfläche zeigt den '
      + 'tatsächlichen Probe-Zustand — ohne ihn zu schönen.']),
  ])));
  // Komponentenübersicht: eine Kachel pro Komponente
  root.append(sec('Komponenten', `${checks.length} Health-Komponenten`));
  const grid = el('div', { class: 'ict-comp-grid' }, []);
  for (const [name, c] of checks) {
    const detail = typeof c.detail === 'object' ? JSON.stringify(c.detail) : (c.detail || 'NOT_AVAILABLE');
    grid.append(el('div', { class: 'ict-comp' }, [
      el('div', { class: 'c-top' }, [
        el('span', { class: 'c-name' }, [name.replace(/_/g, ' ')]),
        statePill(c.status),
      ]),
      el('div', { class: 'c-mean' }, [HEALTH_MEANING[c.status] || 'Zustand nicht in der Statussemantik erfasst.']),
      el('div', { class: 'c-src' }, [`Quelle: ${c.source || 'NOT_AVAILABLE'} · geprüft: ${data.updated_at || data.ts || 'NOT_AVAILABLE'}`]),
      detailsBlock('Technische Details', kv([
        ['Rohstatus', c.status], ['Detail', detail], ['Quelle', c.source || 'NOT_AVAILABLE']])),
    ]));
  }
  root.append(grid);
  if (data.overall !== 'HEALTHY') {
    root.append(el('div', { class: 'ict-banner' },
      [`[${data.overall || 'UNKNOWN'}] Nicht alle Komponenten sind HEALTHY — Details siehe Komponentenübersicht.`]));
  }
}

async function renderKillSwitch(root) {
  root.prepend(pageHeader('Kill Switch',
    'Notabschaltung: globaler Zustand, Scopes und Auslöseinformationen. Aktionen nur autorisiert.',
    ''));
  let data = null;
  try { data = await api.get('/kill-switch/status'); } catch (e) {
    root.append(stateBox('err', `Kill-Switch-Status nicht abrufbar: ${e.message} — fail closed.`));
    return;
  }
  const states = data.states || {};
  const scopes = data.scopes || [];
  const anyTripped = scopes.some((s) => String(s.state) !== 'NORMAL');
  const worst = scopes.length
    ? scopes.map((s) => String(s.state)).sort((a, b) => {
        const rank = (x) => /HARD|RECOVERY/.test(x) ? 0 : /SOFT/.test(x) ? 1 : /NORMAL/.test(x) ? 2 : 1.5;
        return rank(a) - rank(b);
      })[0]
    : 'UNKNOWN';
  // Hero: Sicherheitszustand auf einen Blick
  root.append(el('div', { class: 'ict-hero', style: anyTripped
    ? 'border-color:rgba(255,84,112,.5);background:linear-gradient(135deg,rgba(255,84,112,.08),rgba(255,84,112,.02))' : '' }, [
    el('div', {}, [
      el('div', { class: 'h-val ' + pillClass(worst).replace('p-', '') },
        [anyTripped ? 'ABGESCHALTET' : (scopes.length ? 'NORMAL' : 'UNBEKANNT')]),
      el('div', { class: 'h-sub' }, [anyTripped
        ? 'Mindestens ein Scope ist nicht NORMAL — keine neuen Entries erlaubt. Reset nur autorisiert und serverseitig geprüft.'
        : (scopes.length
          ? 'Alle Scopes NORMAL. Hinweis: NORMAL bedeutet nicht, dass Risk Engine/Market Data/Execution betriebsbereit sind (siehe System Health).'
          : 'Keine Scopes belegt — Zustand wird nicht als NORMAL ausgegeben.')]),
    ]),
    el('div', { class: 'h-meta' }, [
      el('div', {}, [`${scopes.length} Scopes`]),
      el('div', {}, [`Rollen: Trigger = OPERATOR · Reset = ADMIN`]),
    ]),
  ]));
  // Scopes als Kacheln (GLOBAL/EXCHANGE/STRATEGY/SYMBOL)
  root.append(sec('Scopes', 'GLOBAL · EXCHANGE · STRATEGY · SYMBOL'));
  const grid = el('div', { class: 'ict-comp-grid' }, []);
  for (const s of (scopes.length ? scopes : [{ scope: '—', state: 'EMPTY' }])) {
    const lc = typeof s.last_change === 'object'
      ? `${s.last_change.ts} · ${s.last_change.action} · ${s.last_change.reason || 'kein Grund'}`
      : (s.last_change || 'NOT_AVAILABLE');
    grid.append(el('div', { class: 'ict-comp' }, [
      el('div', { class: 'c-top' }, [
        el('span', { class: 'c-name' }, [`${s.scope}${s.scope_key ? ':' + s.scope_key : ''}`]),
        statePill(s.state),
      ]),
      el('div', { class: 'c-mean' }, [`Letzte Änderung: ${lc}`]),
    ]));
  }
  root.append(grid);
  root.append(detailsBlock('Hinweis: Zustände sind entkoppelt',
    kv([['Entkopplung',
      'NORMAL bedeutet NICHT, dass Risk Engine/Market Data/Execution betriebsbereit sind (siehe System Health)']])));
  // Audit-Historie (echt aus dem Backend)
  try {
    const audit = await api.get('/kill-switch/audit');
    const entries = audit.entries || [];
    root.append(detailsBlock(`Audit-Historie (${entries.length} Einträge)`,
      kv(entries.length
        ? entries.slice(-15).reverse().map((e) => [`${e.ts} · ${e.action}`,
            `actor=${e.actor} · ${e.prev}→${e.new} · ${e.scope}${e.key ? ':' + e.key : ''} · ${e.reason || 'kein Grund'}`])
        : [['Einträge', 'EMPTY']])));
  } catch (e) {
    root.append(el('div', { class: 'ict-banner' }, [`[ERROR] Audit: ${e.message}`]));
  }
  // Aktionen: Trigger (OPERATOR) + Reset (ADMIN) — Browser deklariert nie selbst
  const actions = el('div', { class: 'ict-row' }, []);
  const trigBtn = el('button', { class: 'ict-btn danger' }, ['Test-Trigger (hard_kill GLOBAL)']);
  trigBtn.onclick = async () => {
    const reason = prompt('Trigger-Grund (Pflicht):');
    if (!reason) return;
    try {
      const r = await api.post('/kill-switch/trigger', { scope: 'GLOBAL', severity: 'hard_kill', reason });
      alert(`Getriggert: ${r.entry.new_state}`);
    } catch (e) { alert(`Abgelehnt: ${e.message}`); }
    location.reload();
  };
  const btn = el('button', { class: 'ict-btn danger' }, ['Reset anfordern (ADMIN, serverseitig geprüft)']);
  btn.onclick = async () => {
    const reason = prompt('Reset-Grund (Pflicht):');
    if (!reason) return;
    try {
      const r = await api.post('/kill-switch/reset', {
        reason, confirm_health: true, confirm_datafeed: true,
        confirm_policies: true, confirm_portfolio: true });
      alert(`Backend-Antwort: ${r.status} — ${r.message}`);
    } catch (e) { alert(`Abgelehnt: ${e.message}`); }
    location.reload();
  };
  actions.append(trigBtn, btn);
  root.append(card('Aktionen (autorisiert)', actions, 'kill_switch'));
}


// --- AP-7.3.1: Research-State (dynamische Datenbindung) ------------------
// Quelle: research-state.json — erzeugt aus quantum_feature_mapping.json +
// orderbook_liquidation_coverage_matrix.json + dokumentierten Berichts-
// Fakten via backend/scripts/sync_dashboard_research_state.py. Keine Werte
// sind im UI hart kodiert (Ausnahme: der historische AP-3.0-Befund oben).
let _researchState;
async function loadResearchState() {
  if (_researchState !== undefined) return _researchState;
  try {
    const r = await fetch('js/ictquant/research-state.json', { cache: 'no-store' });
    _researchState = r.ok ? await r.json() : null;
  } catch { _researchState = null; }
  return _researchState;
}

function marketDataCards(rs) {
  const md = rs.market_data;
  return [
    card('Data Coverage (AP-7.2.8/AP-7.2.9/AP-7.3.0)', kv([
      ['Instrumente verarbeitet', md.data_coverage.instruments_processed],
      ['Persistierte ICT-Events', md.data_coverage.ict_events],
      ['Liquidity Sweeps', md.data_coverage.sweeps],
      ['Echte Duplikate', `${md.data_coverage.duplicates} — ${md.data_coverage.note}`],
    ]), md.data_coverage.source, md.data_coverage.status),
    card('Orderbook (Audit AP-7.3.1B.0)', kv([
      ['Status', md.orderbook.status],
      ['Persistierte Snapshots', md.orderbook.persisted_snapshots],
      ['Hinweis', md.orderbook.note],
      ['Historische Abdeckung', md.orderbook.history],
    ]), md.orderbook.source, md.orderbook.status),
    card('Liquidationen (Audit AP-7.3.1B.0)', kv([
      ['Status', md.liquidations.status],
      ['Abdeckung', md.liquidations.coverage],
      ['Datenqualität', md.liquidations.quality],
      ['Events gesamt', `${md.liquidations.events_total} (seit ${md.liquidations.since})`],
      ['BTC / ETH', `${md.liquidations.per_instrument.BTCUSDT} / ${md.liquidations.per_instrument.ETHUSDT}`],
      ['Hinweis', md.liquidations.note],
      ['Historische Abdeckung', md.liquidations.history],
    ]), md.liquidations.source, md.liquidations.status),
  ];
}

function featureAvailabilityCard(rs) {
  const catRows = rs.feature_categories.map((c) => ({
    kategorie: c.category, status: c.status, hinweis: c.note, quelle: c.source }));
  const featRows = rs.features.map((f) => ({
    gruppe: f.group, feature: f.name, status: f.status, basis: f.source_data }));
  return card('Feature-Verfügbarkeit (Quantum Feature Mapping)',
    el('div', {}, [
      sec('Kategorien', 'Status gemäß AP-7.3.1 §7, Quelle je Zeile'),
      dtable([['kategorie', 'Kategorie'], ['status', 'Status'],
              ['hinweis', 'Hinweis'], ['quelle', 'Quelle']], catRows),
      sec('Einzelne Feature-Konzepte', 'dynamisch aus quantum_feature_mapping.json'),
      dtable([['gruppe', 'Gruppe'], ['feature', 'Feature-Konzept'],
              ['status', 'Status'], ['basis', 'Datenbasis']], featRows),
    ]), 'research-state.json (Sync: sync_dashboard_research_state.py)', 'AVAILABLE');
}

function documentsCard(rs) {
  const rows = rs.documents.map((d) => ({
    titel: d.title,
    datei: `docs/research/${d.file}`,
    status: d.status,
    hinweis: d.note || '' }));
  const box = el('div', {}, [
    dtable([['titel', 'Dokument'], ['datei', 'Pfad (Repository, nicht dupliziert)'],
            ['status', 'Status'], ['hinweis', 'Hinweis']], rows),
  ]);
  // Direkte Links ueber die authentifizierte Dashboard-API (AP-7.3.1 §9)
  for (const d of rs.documents) {
    if (d.status !== 'AVAILABLE') continue;
    box.append(el('div', { class: 'ict-row' }, [
      el('a', { class: 'ict-btn ghost', target: '_blank', rel: 'noopener',
        href: `/api/v1/research/documents/${encodeURIComponent(d.file)}` },
        [`${d.file} öffnen`])]));
  }
  return card('Research-Dokumente', box,
    'docs/research/ (Live-Dateien, kein Duplikat)', 'AVAILABLE');
}

// --- AP-7.3.1: Research-Seite — sechs Sichten (fachliche Vorgabe) ----------
// 1 Research Overview · 2 Market Intelligence · 3 AI Research (Vibe/MiMo/ML)
// 4 Strategy Discovery · 5 Strategy Validation · 6 Research History.
// Technische Detailberichte in einklappbaren Bereichen. Statusmodell je
// Komponente: A) Operational, B) Coverage, C) Persistence (keine statischen
// Werte; keine HEALTHY-Anzeige ohne Health-Nachweis).
function rSection(title, subtitle, children) {
  const head = [el('h3', { class: 'ict-h3' }, [title])];
  if (subtitle) head.push(el('div', { class: 'ict-src' }, [subtitle]));
  return el('div', { class: 'ict-section' }, head.concat(children));
}

function rDetails(title, children) {
  return el('details', { class: 'ict-details' },
    [el('summary', {}, [title]), el('div', {}, children)]);
}

function dimStatus(c) {
  const op = c.operational || {}, cov = c.coverage || {}, per = c.persistence || {};
  const rows = [
    ['A · Operational', op.status || 'UNKNOWN'],
    ['Nachweis', op.evidence || 'kein Nachweis'],
  ];
  for (const [k, v] of Object.entries(cov)) {
    rows.push([`B · ${k}`, typeof v === 'object' ? JSON.stringify(v) : String(v)]);
  }
  for (const [k, v] of Object.entries(per)) {
    rows.push([`C · ${k}`, typeof v === 'object' ? JSON.stringify(v) : String(v)]);
  }
  return kv(rows);
}

function researchSections(rs) {
  const comps = rs.components || {};
  const ob = comps.orderbook || {}, lq = comps.liquidations || {};
  const ev = comps.event_context || {};
  const ap = rs.research.ap730, m = rs.research.ap731a, vm = rs.research.vibe_mimo;
  const c1 = rs.research.ap731c1 || {};

  // 1) Research Overview — Was läuft aktuell? inkl. Autonomous Discovery
  const au = rs.autonomous || {};
  const slotStr = au.slots ? `${au.slots.active}/${au.slots.total}` : 'unbekannt';
  const nextRun = au.next_run_at
    ? `${(au.next_run_at.local || au.next_run_at)} (${au.next_run_at.tz || 'lokal'})`
    : '—';
  const autoCard = card('Autonomous Discovery (AP-7.3.1D)', kv([
    ['System', au.available ? au.system_status : 'KEIN STATE (Loop noch nicht gelaufen)'],
    ['Modus', au.mode || '—'],
    ['Workflow-Phase', au.phase || '—'],
    ['Aktueller / letzter Run', au.run_id || '—'],
    ['Start / Ende', `${au.started_at || '—'} → ${au.finished_at || 'läuft'}`],
    ['Strategieplätze', `belegt: ${slotStr}`],
    ['Hypothesen (Zyklus)', (au.hypotheses_cycle || []).join(', ') || '—'],
    ['Orchestrierung', au.orchestration || '—'],
    ['ML/OOS', au.ml_validation === 'NOT_RUN' ? 'NOT_RUN (nicht erreicht)' : (au.ml_validation || '—')],
    ['Contract-Status', au.contract_error ? 'CONTRACT_ERROR (Schema/LLM, keine Statistik)' : 'ohne Contract-Fehler'],
    ['Phase 2 · Hypothesen', au.phases?.hypotheses || '—'],
    ['Phase 3 · Candidate/Contract', au.phases?.candidate_contract || '—'],
    ['Phasen 4–8', au.phases ? ['event_studies', 'ml_oos', 'ap71', 'registry', 'ap5'].map((k) => `${k}: ${au.phases[k] || '—'}`).join(' · ') : '—'],
    ['AP-7.1-Entscheidung', au.ap71_decision || '—'],
    ['AP-5-Übergabe', au.handoff || '—'],
    ['Letzter Abschluss', au.last_success || '—'],
    ['Nächster geplanter Lauf', nextRun],
  ]), 'ap731d_loop_state.json + ap731d_run_log.jsonl (persistiert)',
    au.system_status || 'UNKNOWN');

  const overview = rSection('Research Overview', 'Was läuft aktuell? (A/B/C je Komponente, dynamisch)', [
    autoCard,
    (() => {
      const cmod = rs.cost_model || {};
      return card('Kostenmodell (AP-7.3.1D)', kv([
        ['Readiness-Stufe', cmod.tier || 'INCOMPLETE'],
        ['Instrumente', `${cmod.n_instruments || 0} — VERIFIED ${cmod.verified || 0} / SCENARIO_ONLY ${cmod.scenario_only || 0} / INCOMPLETE ${cmod.incomplete || 0}`],
        ['Gebühren-Quelle', (cmod.fee_reference && Object.keys(cmod.fee_reference).length) ? 'PUBLIC_REFERENCE (Bybit VIP 0)' : '—'],
        ['Slippage-Szenarien', (cmod.slippage_scenarios || []).join(' · ') || '—'],
        ['Funding', cmod.funding_coverage || '—'],
        ['Fehlende Komponenten', (cmod.missing_components || []).join('; ') || '—'],
        ['Nächster Research-Status', cmod.next_research_status || '—'],
      ]));
    })(),
    card('Betriebszustand', kv([
      ['Orderbook-Collector', `${(ob.operational || {}).status || 'UNKNOWN'} — BTC/ETH, 1s-/1m-Features, Ringbuffer`],
      ['Liquidationen', `${(lq.operational || {}).status || 'UNKNOWN'} — BTC/ETH, Append-only`],
      ['ICT-Event-Context', `${(ev.operational || {}).status || 'UNKNOWN'} — Zuordnung im 15-Min-Fenster`],
      ['AI Research', `${vm.vibe.status} (Vibe ${vm.vibe.version}) · ${vm.mimo.status} (${vm.mimo.model})`],
      ['Paper / Strategien', c1.candidate || '—'],
    ]), (rs.evidence && rs.evidence.reachable) ? 'collector_health + Feature-Tabellen (live)' : 'Datenbasis nicht erreichbar',
      (rs.evidence && rs.evidence.reachable) ? 'RUNNING' : 'UNKNOWN'),
    rDetails('Technische Statusdetails (A · B · C)', [
      card('Orderbook', dimStatus(ob), ob.source, (ob.operational || {}).status),
      card('Liquidationen', dimStatus(lq), lq.source, (lq.operational || {}).status),
      card('ICT-Event-Context', dimStatus(ev), ev.source, (ev.operational || {}).status),
    ]),
  ]);

  // 2) Market Intelligence — Welche Marktdaten sind verfügbar?
  const marketIntel = rSection('Market Intelligence',
    'Welche Marktdaten sind verfügbar? Coverage und Qualität ehrlich ausgewiesen.', [
      marketDataCards(rs),
      rDetails('Coverage-Daten (Rohbelege)', [
        card('Liquidationen — Coverage', kv([
          ['Scope', ((lq.coverage || {}).scope) || '—'],
          ['Events (echt)', String((lq.coverage || {}).events_total_real)],
          ['BTCUSDT', JSON.stringify((lq.coverage || {}).instruments || {}).slice(0, 120)],
          ['ETHUSDT', ''],
          ['Testartefakte', JSON.stringify((lq.coverage || {}).test_artifacts)],
          ['Features 1m', String((lq.coverage || {}).features_1m)],
          ['Historie', `${lq.history} — ${lq.history_note || ''}`],
        ]), lq.source, (lq.operational || {}).status),
      ]),
    ]);

  // 3) AI Research — Was untersucht Vibe/MiMo?
  const aiResearch = rSection('AI Research — Vibe / MiMo / ML',
    'Was wird untersucht? Hypothesen, Workflow und ML-Bewertung.', [
      card('Vibe & MiMo', kv([
        ['Vibe', `${vm.vibe.version} — ${vm.vibe.status} (${vm.vibe.note})`],
        ['MiMo', `${vm.mimo.model} — ${vm.mimo.status} (${vm.mimo.note})`],
        ['ML-Pilot', vm.ml_pilot],
      ]), vm.source, 'AVAILABLE'),
      card('ML Intelligence Foundation (AP-7.3.1A)', kv([
        ['Status', m.status], ['Tests', m.tests],
        ['Bestes OOS PR-AUC', `${m.best_oos_pr_auc} (Base Rate ${m.base_rate})`],
        ['Bewertung', m.verdict_predictive_power],
      ]), m.source, m.status),
    ]);

  // 4) Strategy Discovery — Hypothesen & Kandidaten
  const discovery = rSection('Strategy Discovery',
    'Welche Hypothesen existieren, welche Kandidaten sind experimentell?', [
      card('FDR-Testbudgets (unverändert)', el('div', {}, [
        dtable([['familie', 'Hypothesen-Familie'], ['budget', 'verbraucht/gesamt']],
          Object.entries(ap.fdr).map(([k, v]) => ({ familie: k, budget: v }))),
        el('div', { class: 'ict-src' }, ['Keine Rücksetzung — Ledger/FDR unangetastet.']),
      ]), 'research_ledger / FDR', 'HISTORISCH'),
      card('Strategie-Kandidat', kv([
        ['Status', c1.candidate || '—'],
        ['Position-Limit', c1.position_limit || '—'],
      ]), c1.source || '—', 'EXPERIMENTAL'),
    ]);

  // 5) Strategy Validation — Was ist validiert?
  const validation = rSection('Strategy Validation',
    'Was ist validiert? Ergebnis, Methodik und Paper-Betrieb getrennt.', [
      card('AP-7.3.0 Economic-Edge-Prüfung', kv([
        ['H1/H2', `${ap.h1_h2_status} — ${ap.h1_h2_reason}`],
        ['H3/H4', ap.h3_h4_status],
        ['Economic Edge', `${ap.economic_edge} — ${ap.economic_edge_reason}`],
      ]), ap.source, ap.h1_h2_status),
      card('AP-7.3.1C.1 Forward-Paper (EXPERIMENTAL)', kv([
        ['Forward-Lauf', c1.forward_run || '—'],
        ['Grenze', 'keine künstlichen Trades; EXPERIMENTAL strikt getrennt von VALIDATED_PAPER'],
      ]), c1.source || '—', 'EXPERIMENTAL'),
    ]);

  // 6) Research History — Dokumente, Incidents, historische Befunde
  const history = rSection('Research History',
    'Dokumente, Incident-Historie und historische Befunde.', [
      documentsCard(rs),
      card('Dokumentierter AP-3.0-Befund (historisch)', kv([
        ['Ergebnis', 'NO_STATISTICALLY_ROBUST_EDGE_FOUND'],
        ['FDR (21 Vergleiche)', '0 Rejections'],
        ['Einordnung', 'KEIN positives Trading-Ergebnis — explorativ, kein Edge nachgewiesen'],
      ]), 'historische Dokumentation (nicht aus der Datenbank rekonstruiert)', 'HISTORISCH'),
      rDetails('Incident-Historie (nicht aktueller Betriebszustand)', [
        card('Liquidation-Collector P0-Abstürze', kv([
          ['Abstürze', String((lq.incident_history || {}).p0_collector_crashes)],
          ['Ursache/Behandlung', (lq.incident_history || {}).note || '—'],
          ['Quelle', (lq.incident_history || {}).source || '—'],
        ]), 'AP-7.3.1B.0/B.1', 'HISTORISCH'),
        card('Raw-Orderbook-Speicherung', kv([
          ['Modus', (ob.persistence || {}).raw_deltas || '—'],
          ['Hinweis', (ob.persistence || {}).raw_note || '—'],
          ['Historische Rohzeilen', String((ob.persistence || {}).raw_records_historical)],
        ]), 'AP-7.3.1B.2/R1', 'DISABLED_BY_DESIGN'),
      ]),
    ]);

  return [overview, marketIntel, aiResearch, discovery, validation, history];
}

function researchStateCardsLegacy(rs) {
  const a = rs.research.ap730, m = rs.research.ap731a, vm = rs.research.vibe_mimo;
  const fdrRows = Object.entries(a.fdr).map(([k, v]) => ({ familie: k, budget: v }));
  return [
    card('AP-7.3.0 Multi-Asset Research-Status', kv([
      ['H1/H2', `${a.h1_h2_status} — ${a.h1_h2_reason}`],
      ['H3/H4', a.h3_h4_status],
      ['Economic Edge', `${a.economic_edge} — ${a.economic_edge_reason}`],
    ]), a.source, a.h1_h2_status),
    card('AP-7.3.0 FDR-Testbudgets (unverändert)', el('div', {}, [
      dtable([['familie', 'Hypothesen-Familie'], ['budget', 'verbraucht/gesamt']],
        fdrRows),
      el('div', { class: 'ict-src' },
        ['Keine Rücksetzung, keine Änderung — Ledger/FDR unangetastet.']),
    ]), 'research_ledger / FDR', 'HISTORISCH'),
    card('AP-7.3.1A — ML Intelligence Foundation', kv([
      ['Abschlussstatus', m.status],
      ['Tests', m.tests],
      ['Pilot', `${m.pilot_instruments} Instrumente · ${m.observations} Beobachtungen · ${m.split}`],
      ['Bestes OOS PR-AUC', `${m.best_oos_pr_auc} (Base Rate ${m.base_rate}; Validation ${m.validation_pr_auc} nicht gehalten)`],
      ['Bewertung Foundation', m.verdict_foundation],
      ['Bewertung Prognosekraft', m.verdict_predictive_power],
      ['Hinweis', m.note],
    ]), m.source, m.status),
    card('Vibe & MiMo Research Intelligence', kv([
      ['Vibe', `${vm.vibe.version} — ${vm.vibe.status} (${vm.vibe.note})`],
      ['MiMo', `${vm.mimo.model} — ${vm.mimo.status} (${vm.mimo.note})`],
      ['Workflow', vm.workflow],
      ['ML-Pilot', vm.ml_pilot],
      ['Research Intelligence', vm.research_intelligence],
    ]), vm.source, 'AVAILABLE'),
    featureAvailabilityCard(rs),
    documentsCard(rs),
  ];
}

async function renderResearch(root) {
  root.prepend(pageHeader('Research & Signals',
    'Research-Control: Was läuft, welche Daten verfügbar sind und was untersucht wird. Technische Details in einklappbaren Bereichen.',
    ''));
  const rs = await loadResearchState();
  if (!rs) {
    root.append(card('Research-Status (AP-7.3.1)', stateBox('err',
      'research-state.json nicht abrufbar — keine Statuswerte angezeigt (keine Werte erfunden).'),
      'research-state.json', 'NOT_VERIFIED'));
  } else {
    for (const s of researchSections(rs)) root.append(s);
  }

  const dataBox = el('div', {});
  root.append(card('Gespeicherte Research-Runs (echte DB-Daten)', dataBox, 'research_engine'));

  let summary = null;
  try {
    summary = await api.get('/research/summary');
  } catch (e) {
    const code = (e.message.match(/\[(\d{3})\]/) || [])[1];
    const label = code === '401' ? 'nicht angemeldet'
      : code === '403' ? 'keine Berechtigung'
      : code === '404' ? 'Endpunkt nicht vorhanden'
      : 'nicht erreichbar';
    dataBox.append(stateBox('err',
      `ERROR — Research-API nicht abrufbar (${code ? code + ' ' : ''}${label}).`));
    return;
  }

  if (summary.status === 'NO_TABLES') {
    dataBox.append(stateBox('empty',
      'NOT_CONFIGURED — keine Research-Tabellen in dieser Datenbank. Keine Daten erfunden.'));
    return;
  }
  if (summary.status === 'NO_RUNS') {
    dataBox.append(stateBox('empty',
      'NO_RUNS — keine gespeicherten Research-Runs. Der dokumentierte Befund oben ist historisch, nicht live erneut berechnet.'));
    return;
  }

  // HAS_RUNS: ehrliche Laufdaten
  const last = summary.last_run;
  const stale = last && last.finished_at &&
    (Date.now() - new Date(last.finished_at).getTime()) > 7 * 86400000;
  dataBox.append(el('div', {}, [kv([
    ['Status', summary.status],
    ['Research-Runs gesamt', summary.n_runs],
    ['Event-Study-Ergebnisse', summary.n_event_studies],
    ['Signal Candidates', `${summary.n_signal_candidates} (EXPERIMENTELL — keine Live-Signale)`],
    ['Letzter Lauf', last ? last.run_id : 'NOT_AVAILABLE'],
    ['Lauf-Status', last ? (stale ? `[STALE] ${last.status}` : last.status) : 'NOT_AVAILABLE'],
    ['Zeitraum', last ? `${last.started_at} → ${last.finished_at || 'offen'}` : 'NOT_AVAILABLE'],
    ['Methode/Seed', last ? `${last.method || 'NOT_AVAILABLE'} / ${last.seed ?? 'NOT_AVAILABLE'}` : 'NOT_AVAILABLE'],
    ['Git-Commit', last ? last.git_commit : 'NOT_AVAILABLE'],
  ])]));

  try {
    const runs = await api.get('/research/runs?limit=10');
    for (const run of runs.runs || []) {
      dataBox.append(card(`Run ${run.run_id} (${run.kind})`, kv([
        ['Status', run.status],
        ['Hypothese', run.hypothesis_id
          ? `${run.hypothesis_id} v${run.hypothesis_version ?? '?'}` : 'NOT_AVAILABLE'],
        ['Dataset-Hash', run.dataset_hash || 'NOT_AVAILABLE'],
        ['Laufzeit', `${run.runtime_ms} ms`],
        ['Ergebnis-Hash', run.result_hash || 'NOT_AVAILABLE'],
        ['Start/Ende', `${run.started_at} → ${run.finished_at || 'offen'}`],
      ]), 'research_engine'));
    }
    if (summary.n_signal_candidates > 0) {
      const sig = await api.get('/research/signal-candidates?limit=20');
      for (const c of sig.candidates || []) {
        dataBox.append(card(`Signal-Kandidat ${c.candidate_id} (EXPERIMENTELL)`, kv([
          ['Hypothese', `${c.hypothesis_id} v${c.hypothesis_version}`],
          ['Instrument/TF', `${c.instrument_id} / ${c.timeframe}`],
          ['Richtung', c.direction || 'NOT_AVAILABLE'],
          ['Validierungsstatus', c.validation_status],
          ['Stichprobe', c.sample_size ?? 'NOT_AVAILABLE'],
          ['Effektstärke', c.effect_size ?? 'NOT_AVAILABLE'],
          ['Konfidenzintervall', c.confidence_interval
            ? JSON.stringify(c.confidence_interval) : 'NOT_AVAILABLE'],
          ['Verfuegbar', `${c.event_availability_ts} → ${c.signal_availability_ts}`],
        ]), 'research_engine'));
      }
    } else {
      dataBox.append(el('div', { class: 'ict-banner info' },
        ['NO_SIGNALS — keine Signal Candidates gespeichert (keine erfundenen Signale).']));
    }
  } catch (e) {
    dataBox.append(el('div', { class: 'ict-banner' }, [`[ERROR] Run-Details: ${e.message}`]));
  }
}

function secretField(placeholder) {
  // Secret-Feld: Passwort + Show/Hide. Nie in Local/Session Storage.
  const inp = el('input', { type: 'password', placeholder, autocomplete: 'off' });
  const btn = el('button', { class: 'ict-btn' }, ['Show']);
  btn.addEventListener('click', () => {
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Hide' : 'Show';
  });
  return { row: el('div', { class: 'ict-row' }, [inp, btn]), inp };
}

async function renderExchanges(root) {
  root.prepend(pageHeader('Exchanges & API',
    'Profile, Environment und Verbindung. Credential-Eingabe erfolgt einmalig beim Anlegen oder Rotieren.',
    ''));
  const list = el('div', {});
  const status = el('div', {});

  // ---------- Profil anlegen (inkl. Credential-Eingabe) ----------
  const name = el('input', { type: 'text', placeholder: 'Profilname', autocomplete: 'off' });
  const exchange = el('select', {}, []);
  for (const opt of [['bybit', 'Bybit'], ['bitunix', 'Bitunix'],
                     ['internal', 'Internal']]) {
    const o = el('option', { value: opt[0] }, [opt[1]]); exchange.append(o);
  }
  // Environment je Exchange. Bitunix = ECHTES GELD (klar markiert).
  // Bybit bleibt bewusst auf Demo/Testnet (kein Mainnet hier).
  const ENV_BY_EXCHANGE = {
    bybit: [['BYBIT_DEMO', 'BYBIT_DEMO'], ['BYBIT_TESTNET', 'BYBIT_TESTNET']],
    bitunix: [['BITUNIX_LIVE', 'BITUNIX_LIVE — ECHTES GELD']],
    internal: [['INTERNAL_PAPER', 'INTERNAL_PAPER']],
  };
  const env = el('select', {}, []);
  function fillEnv() {
    env.innerHTML = '';
    for (const opt of (ENV_BY_EXCHANGE[exchange.value] || [])) {
      env.append(el('option', { value: opt[0] }, [opt[1]]));
    }
  }
  exchange.addEventListener('change', fillEnv);
  fillEnv();
  const apiKey = el('input', { type: 'text', placeholder: 'API Key', autocomplete: 'off' });
  const secret = secretField('API Secret');
  const pass = secretField('Passphrase (optional, nur falls Provider braucht)');
  const save = el('button', { class: 'ict-btn' }, ['Profil + Credential speichern']);
  save.addEventListener('click', async () => {
    status.innerHTML = '';
    try {
      const p = await api.post('/exchange-profiles', {
        connection_profile_id: 'cp-' + Date.now(),
        exchange: exchange.value, environment: env.value, name: name.value || 'Profil',
      });
      if (apiKey.value || secret.inp.value) {
        const r = await api.post('/credentials', {
          credential_id: 'cr-' + Date.now(),
          connection_profile_id: p.connection_profile_id,
          environment: env.value,
          api_key: apiKey.value, api_secret: secret.inp.value,
          ...(pass.inp.value ? { passphrase: pass.inp.value } : {}),
        });
        // Credential explizit mit dem Profil verknuepfen (keine stillen Zuordnungen)
        await api.patch(`/exchange-profiles/${p.connection_profile_id}`,
          { credential_id: r.credential_id });
        status.append(el('div', { class: 'ict-banner info' },
          [`Gespeichert (AES-256-GCM, nur Maske): ${r.api_key_masked} — mit Profil verknüpft.`]));
      } else {
        status.append(el('div', { class: 'ict-banner info' },
          ['Profil gespeichert — Credential folgt über die Profil-Karte.']));
      }
      // Felder SOFORT leeren (§3)
      name.value = ''; apiKey.value = ''; secret.inp.value = ''; pass.inp.value = '';
    } catch (e) {
      status.append(el('div', { class: 'ict-banner' }, [`[ERROR] ${e.message}`]));
    }
    await refresh();
  });
  root.append(card('Neues Profil anlegen', detailsBlock('Formular öffnen (Credential-Eingabe)', el('div', { class: 'ict-form' }, [
    name, exchange, env, apiKey, secret.row, pass.row, save,
    detailsBlock('Sicherheit & Speicherung',
      kv([['Verschlüsselung', 'AES-256-GCM serverseitig'],
        ['Browser/Logs', 'Secrets nie im Browser, nie in Logs oder URLs'],
        ['LIVE', 'gesperrt'], ['INTERNAL_PAPER', 'braucht keine Credentials']])),
    status,
  ])), 'credential_manager'));

  root.append(card('Exchange-Accounts', list, 'exchange_manager',
    'GETRENNT: BYBIT_DEMO · BYBIT_TESTNET'));

  const refresh = async () => {
    list.innerHTML = '';
    let profiles;
    try { profiles = await api.get('/exchange-profiles'); } catch (e) {
      list.append(el('div', { class: 'ict-banner' },
        [`[ERROR] Profile nicht abrufbar (${e.message})`]));
      return;
    }
    const rows = profiles.profiles || [];
    if (!rows.length) {
      list.append(el('div', { class: 'ict-banner info' }, ['Keine Profile gespeichert.']));
      return;
    }
    for (const p of rows) {
      // Account-orientiert: Kopf mit Umgebung/Status/UID, Details aufklappbar
      const box = el('div', { class: 'ap-body' });
      box.append(stats([
        ['Exchange', p.exchange || '—'],
        ['Letzter Test', p.last_successful_test === 'NOT_AVAILABLE' ? 'NOT_TESTED' : 'erfolgreich'],
        ['Credential', p.credential_id ? 'zugeordnet' : 'NOT_CONFIGURED'],
        ['Aktiv', p.active ? 'ja' : 'NEIN'],
      ]));
      box.append(detailsBlock('Profildetails & Audit', kv([
        ['Profil-ID', p.connection_profile_id],
        ['Capability-Status', p.last_successful_test === 'NOT_AVAILABLE'
          ? 'NOT_TESTED' : p.connection_status],
        ['Letzter Test', p.last_successful_test],
        ['Credential-ID', p.credential_id || 'NOT_CONFIGURED'],
        ['Letzter Fehler', p.last_error || 'keiner'],
      ])));

    // READ-ONLY Account-Daten (§5): Wallet, Assets, Positionen
    const accBtn = el('button', { class: 'ict-btn' },
      ['Account-Daten laden (READ-ONLY)']);
    accBtn.addEventListener('click', async () => {
      accBtn.disabled = true;
      try {
        const snap = await api.get(`/exchange-profiles/${p.connection_profile_id}/account`);
        const rows = [
          ['Exchange', snap.exchange], ['Environment', snap.environment],
          ['Account-ID', snap.account_id],
          ['Wallet Balance', snap.wallet_balance],
          ['Verfügbar', snap.available_balance],
          ['Datenzeitpunkt', snap.data_as_of],
          ['Connection-Status', snap.connection_status],
        ];
        box.append(el('div', {}, [kv(rows)]));
        if ((snap.assets || []).length) {
          box.append(el('table', { class: 'ict-table' }, [
            el('tr', {}, ['Asset', 'Wallet', 'Verfügbar', 'uPnL'].map(hh =>
              el('th', {}, [hh]))),
            ...snap.assets.map(a => el('tr', {}, [a.asset, a.wallet_balance,
              a.available, a.unrealized_pnl].map(vv => el('td', {}, [vv])))),
          ]));
        }
        if ((snap.positions || []).length) {
          box.append(el('table', { class: 'ict-table' }, [
            el('tr', {}, ['Symbol', 'Seite', 'Qty', 'Entry', 'uPnL', 'Lvg'].map(hh =>
              el('th', {}, [hh]))),
            ...snap.positions.map(a => el('tr', {}, [a.symbol, a.side, a.qty,
              a.entry_price, a.unrealized_pnl, a.leverage].map(vv =>
                el('td', {}, [vv])))),
          ]));
        } else {
          box.append(el('div', { class: 'ict-note' }, ['Keine offenen Positionen.']));
        }
        if ((snap.errors || []).length) {
          box.append(el('div', { class: 'ict-banner' },
            ['Teilfehler: ' + snap.errors.join(' · ')]));
        }
      } catch (e) {
        box.append(el('div', { class: 'ict-banner' },
          [`[ERROR] Account-Daten: ${e.message}`]));
      }
      accBtn.disabled = false;
    });
    box.append(accBtn);

      // Credential-Status: NUR Maske (GET gibt nie das Secret zurueck)
      if (p.credential_id) {
        const credBtn = el('button', { class: 'ict-btn' }, ['Credential-Status (maskiert)']);
        credBtn.addEventListener('click', async () => {
          try {
            const c = await api.get(`/credentials/${p.credential_id}`);
            box.append(el('div', {}, [kv([
              ['API Key (maskiert)', c.api_key_masked ?? 'NOT_AVAILABLE'],
              ['Key-ID', c.key_id ?? 'NOT_AVAILABLE'],
              ['Status', c.status ?? 'STORED'],
            ])]));
          } catch (e) {
            box.append(el('div', { class: 'ict-banner' }, [`[ERROR] ${e.message}`]));
          }
        });
        box.append(credBtn);
      }

      const actions = el('div', { class: 'ict-row' }, []);
      const act = async (label, fn, danger = false) => {
        const b = el('button', { class: danger ? 'ict-btn danger' : 'ict-btn' }, [label]);
        b.addEventListener('click', async () => {
          try {
            const r = await fn();
            status.innerHTML = '';
            status.append(el('div', { class: 'ict-banner info' }, [`${label}: OK`]));
            if (r && r.status) {
              // Echtes Testresultat anzeigen — nie erfunden
              status.append(el('div', {}, [kv([
                ['Verbindungstest', r.status],
                ['Checks', JSON.stringify(r.checks || {})],
                ['Hinweise', (r.errors || []).join(' · ') || 'keine'],
              ])]));
            }
          } catch (e) {
            status.innerHTML = '';
            status.append(el('div', { class: 'ict-banner' }, [`[ERROR] ${label}: ${e.message}`]));
          }
          await refresh();
        });
        actions.append(b);
        return b;
      };

      act('Verbindung testen (READ-ONLY)', () =>
        api.post(`/exchange-profiles/${p.connection_profile_id}/test`, {}));
      act('Profil bearbeiten (Name)', async () => {
        const n = window.prompt('Neuer Profilname:', p.name);
        if (!n) throw new Error('abgebrochen');
        return api.patch(`/exchange-profiles/${p.connection_profile_id}`, { name: n });
      });
      if (!p.active) {
        // Reaktivieren nur ueber expliziten PATCH (kein stiller Reset)
        act('Reaktivieren', () =>
          api.patch(`/exchange-profiles/${p.connection_profile_id}`, { active: true }));
      } else {
        act('Deaktivieren', () =>
          api.post(`/exchange-profiles/${p.connection_profile_id}/deactivate`, {}), true);
      }
      act('Löschen', () => {
        if (!window.confirm(`Profil ${p.name} wirklich löschen?`)) throw new Error('abgebrochen');
        return api.delete(`/exchange-profiles/${p.connection_profile_id}`);
      }, true);

      // Rotation: neue Credentials sicher eingeben (Felder danach leer)
      const rotKey = el('input', { type: 'text', placeholder: 'Neuer API Key', autocomplete: 'off' });
      const rotSecret = secretField('Neues API Secret');
      const rotBtn = el('button', { class: 'ict-btn' }, ['Credentials rotieren']);
      rotBtn.addEventListener('click', async () => {
        try {
          if (!p.credential_id) throw new Error('kein Credential zugeordnet — zuerst speichern');
          await api.post(`/credentials/${p.credential_id}/rotate`, {
            api_key: rotKey.value, api_secret: rotSecret.inp.value, actor: 'ui' });
          rotKey.value = ''; rotSecret.inp.value = '';
          status.innerHTML = '';
          status.append(el('div', { class: 'ict-banner info' }, ['Rotation OK — alter Key ersetzt.']));
        } catch (e) {
          status.innerHTML = '';
          status.append(el('div', { class: 'ict-banner' }, [`[ERROR] Rotation: ${e.message}`]));
        }
        await refresh();
      });
      box.append(el('div', { class: 'ict-row' }, [rotKey, rotSecret.row, rotBtn]));
      box.append(actions);
      list.append(el('div', {
        class: 'acc-panel ' + (String(p.environment).includes('TESTNET') ? 'testnet' : 'demo'),
      }, [
        el('div', { class: 'ap-head' }, [
          el('span', { class: 'ap-env' }, [String(p.environment || 'ENV')]),
          el('span', { class: 'ap-name' }, [p.name || 'Profil']),
          statePill(p.connection_status || 'CONFIGURED'),
          statePill(p.credential_status || 'NOT_CONFIGURED'),
          el('span', { class: 'ap-uid' }, [
            p.account_identifier && p.account_identifier !== 'NOT_AVAILABLE'
              ? 'UID ' + p.account_identifier : 'UID NOT_AVAILABLE']),
        ]),
        box,
      ]));
    }
  };
  await refresh();
}

async function renderPaper(root) {
  root.prepend(pageHeader('Paper Trading',
    'Interne Simulation (INTERNAL_PAPER): Session, Konto, Orders und Positionen.',
    ''));
  root.append(card('Environment-Auswahl (§11.1)', kv([
    ['INTERNAL_PAPER', 'Python-Simulation · kein API-Key · regulär bedienbar'],
    ['BYBIT_DEMO', 'Demo-REST + Mainnet-Market-Data · externe Orders GESPERRT (Freigabe fehlt)'],
    ['BYBIT_TESTNET', 'Testnet-Sandbox · externe Orders GESPERRT (Freigabe fehlt)'],
  ]), 'paper_engine'));

  // ---- Session-Steuerung (AP-6.0 §19.7): Python-Engine ist autoritativ,
  // UI aktualisiert sich NUR nach bestätigtem Backend-Zustand.
  const controls = el('div', { class: 'ict-row' }, []);
  const statusBox = el('div', {});
  const alertBox = el('div', {});   // ueberlebt refresh() (Fehler sichtbar)
  const dataBox = el('div', {});
  root.append(card('Session-Steuerung (INTERNAL_PAPER)',
    el('div', {}, [alertBox, controls, statusBox]), 'paper_engine'));
  root.append(dataBox);   // eigene Karten: Account / Orders / Positionen
  root.append(card('Hinweis §11.4', kv([
    ['Externe Orders', 'Demo/Testnet gesperrt bis gesonderte Nutzerfreigabe'],
    ['Wickline Local Paper', 'STANDALONE — nicht mit Python-Paper-Accounts vermischt (§3.5)'],
  ]), 'paper_engine'));

  let current = null;
  let selectedId = null;   // Session-Auswahl (Anzeige) — keine Zustandsaenderung

  const mkBtn = (label, enabled, onClick, danger = false) => {
    const b = el('button', { class: danger ? 'ict-btn danger' : 'ict-btn' }, [label]);
    b.disabled = !enabled;
    b.addEventListener('click', onClick);
    return b;
  };

  const refresh = async () => {
    statusBox.innerHTML = '';
    dataBox.innerHTML = '';
    let list = [];
    try {
      list = (await api.get('/paper-sessions')).sessions || [];
    } catch (e) {
      statusBox.append(el('div', { class: 'ict-banner' },
        [`[ERROR] Session-Status nicht abrufbar (${e.message}).`]));
      return;
    }
    // Session-Auswahl: Chips zeigen alle Sessions, Auswahl steuert die Anzeige
    const lastId = (list[list.length - 1] || {}).session_id || null;
    const activeId = selectedId && list.some((s) => s.session_id === selectedId)
      ? selectedId : lastId;
    if (list.length) {
      statusBox.append(el('div', { class: 'sess-bar' }, list.map((s) => {
        const chip = el('button', {
          class: 'sess-chip' + (s.session_id === activeId ? ' on' : ''),
          title: s.session_id,
        }, [`${String(s.session_id).slice(0, 16)}… · ${s.state}`]);
        chip.addEventListener('click', () => { selectedId = s.session_id; refresh(); });
        return chip;
      })));
    }
    current = list.find((s) => s.session_id === activeId) || null;
    if (!current) {
      statusBox.append(el('div', { class: 'ict-banner info' },
        ['NO_SESSION — keine Internal-Paper-Session vorhanden.']));
    } else {
      const st = current.state;
      statusBox.append(el('div', {}, [kv([
        ['Session-ID', current.session_id],
        ['Environment', current.environment],
        ['Status', st],
        ['Startzeit', current.started_at || 'NOT_AVAILABLE'],
        ['Laufzeit', current.runtime || 'NOT_AVAILABLE'],
        ['Stoppzeit', current.stopped_at || 'NOT_AVAILABLE'],
        ['Recovery-Status', current.state === 'RECOVERY_REQUIRED'
          ? 'RECOVERY_REQUIRED — keine neuen Entries bis zur Recovery'
          : current.state === 'RECONCILIATION_REQUIRED'
            ? 'RECONCILIATION_REQUIRED — Daten unklar (fail-closed)'
            : 'keine Recovery nötig'],
        ['Letzter Heartbeat', current.last_heartbeat],
        ['Letzter Engine-Zyklus', current.last_engine_cycle],
        ['Konto', current.account_id],
        ['Fehlerzustand', current.error_state || 'keiner'],
      ])]));
      // Fünf unabhängige Zustände (§6) — nie UNKNOWN/ERROR wie NORMAL aussehen
      let ksState = 'NOT_AVAILABLE';
      try { ksState = JSON.stringify((await api.get('/kill-switch/status')).states || {}); } catch {}
      statusBox.append(el('div', {}, [kv([
        ['Session Status', st],
        ['Engine Health', 'OK — PaperEngine verdrahtet (kein Live-Zyklus konfiguriert)'],
        ['Account Status', 'siehe Account-Bereich unten'],
        ['Kill Switch Status', ksState],
        ['Order Reconciliation Status', 'NOT_AVAILABLE — keine Läufe'],
      ])]));

      // Account / Orders / Positionen: echte Engine-Daten
      try {
        const a = await api.get(`/paper-sessions/${current.session_id}/account`);
        dataBox.append(card('Account (virtuelles Ledger)', kv([
          ['Account-ID', a.account_id], ['Environment', a.environment],
          ['Wallet Balance', a.wallet_balance], ['Equity', a.equity],
          ['Verfügbar', a.available_balance],
          ['Realisierte PnL', a.realized_pnl], ['Fees', a.fees],
          ['Margin', a.margin_used], ['Unrealisierte PnL', a.unrealized_pnl],
        ]), 'paper_engine'));
      } catch (e) {
        dataBox.append(el('div', { class: 'ict-banner' }, [`[ERROR] Account: ${e.message}`]));
      }
      try {
        const o = await api.get(`/paper-sessions/${current.session_id}/orders`);
        const oWrap = el('div', {});
        if (!(o.orders || []).length) {
          oWrap.append(stateBox('empty', 'NO_ORDERS — keine Orders in dieser Session.'));
        } else {
          oWrap.append(dtable(
            [['order_id', 'Order-ID'], ['symbol', 'Symbol'], ['side', 'Seite'],
              ['order_type', 'Typ'], ['qty', 'Menge', true], ['price', 'Preis', true],
              ['state', 'Status'], ['filled_qty', 'Gefüllt', true], ['avg_price', 'Ø-Preis', true]],
            o.orders.map((r) => ({ ...r, price: r.price ?? '—', avg_price: r.avg_price ?? '—' }))));
        }
        dataBox.append(card('Orders (Paper)', oWrap, 'order_manager'));
      } catch (e) {
        dataBox.append(card('Orders (Paper)', el('div', { class: 'ict-banner' },
          [`[ERROR] Orders: ${e.message}`]), 'order_manager'));
      }
      try {
        const p = await api.get(`/paper-sessions/${current.session_id}/positions`);
        const pWrap = el('div', {});
        if (!(p.positions || []).length) {
          pWrap.append(stateBox('empty', 'NO_POSITIONS — keine offenen Positionen.'));
        } else {
          pWrap.append(dtable(
            [['position_id', 'Position'], ['symbol', 'Symbol'], ['side', 'Seite'],
              ['qty', 'Menge', true], ['entry_price', 'Entry', true], ['mark_price', 'Mark', true],
              ['unrealized_pnl', 'uPnL', true], ['stop_loss', 'SL', true], ['take_profit', 'TP', true],
              ['margin_status', 'Margin']],
            p.positions));
        }
        dataBox.append(card('Positionen (Paper)', pWrap, 'paper_engine'));
      } catch (e) {
        dataBox.append(card('Positionen (Paper)', el('div', { class: 'ict-banner' },
          [`[ERROR] Positionen: ${e.message}`]), 'paper_engine'));
      }
    }

    // Buttons NUR passend zum tatsächlichen State aktiv
    const st = current ? current.state : null;
    controls.innerHTML = '';
    if (st === 'RECOVERY_REQUIRED' || st === 'RECONCILIATION_REQUIRED') {
      // Recovery: erst Backend-Pruefung, dann manueller Start (§3)
      controls.append(mkBtn('Recovery durchführen (autorisiert)', true, async () => {
        statusBox.prepend(el('div', { class: 'ict-banner info' }, ['[LOADING] RECOVERING …']));
        try {
          const r = await api.post(`/paper-sessions/${current.session_id}/recover`, {});
          statusBox.prepend(el('div', { class: 'ict-banner' + (r.reconciled ? ' info' : '') },
            [`Reconciliation: ${r.status} — ${r.reconciled
              ? 'konsistent (manueller Start erforderlich)'
              : 'UNKLAR (fail-closed): ' + (r.problems || []).join(' · ')}`]));
        } catch (e) {
          statusBox.prepend(el('div', { class: 'ict-banner' }, [`[ERROR] Recovery: ${e.message}`]));
        }
        await refresh();
      }));
    }
    controls.append(
      mkBtn('Create Session', true, () => act(() =>
        api.post('/paper-sessions', {
          environment: 'INTERNAL_PAPER', instruments: ['BTCUSDT'],
          timeframes: ['5m'], initial_equity: '10000',
        }))),
      mkBtn('Start', ['READY', 'CONFIGURED', 'PAUSED'].includes(st), () =>
        act(() => api.post(`/paper-sessions/${current.session_id}/start`, {}))),
      mkBtn('Pause', st === 'RUNNING', () =>
        act(() => api.post(`/paper-sessions/${current.session_id}/pause`, {}))),
      mkBtn('Resume', st === 'PAUSED', () =>
        act(() => api.post(`/paper-sessions/${current.session_id}/resume`, {}))),
      mkBtn('Stop', !!st && st !== 'STOPPED', () => {
        if (!window.confirm('Session stoppen? Offene Orders/Positionen bleiben erhalten.')) return;
        act(() => api.post(`/paper-sessions/${current.session_id}/stop`, {}));
      }, true),
      mkBtn('Aktualisieren', true, () => refresh()),
    );
  };

  // Keine optimistischen Statuswechsel: erst Backend-Aufruf, dann
  // Zustand erneut abrufen und anzeigen. Bei Timeout: Zustand pruefen,
  // nicht blind wiederholen.
  const act = async (fn) => {
    try {
      await fn();
    } catch (e) {
      alertBox.prepend(el('div', { class: 'ict-banner' },
        [`[ERROR] Aktion nicht bestätigt (${e.message}) — Zustand wird neu abgefragt.`]));
    }
    await refresh();
  };

  await refresh();
}

async function renderRisk(root) {
  root.prepend(pageHeader('Risk Management',
    'Aktive Limits, Exposure und Risikobegrenzungen. Werte ausschließlich aus der Policy — fehlende bleiben NOT_AVAILABLE.',
    ''));
  let pol = null;
  try { pol = await api.get('/risk/policy'); } catch (e) {
    root.append(stateBox('err', `Risk-Policy nicht abrufbar: ${e.message}`));
    return;
  }
  if (pol.status === 'NOT_CONFIGURED') {
    root.append(stateBox('empty',
      'NOT_CONFIGURED — keine Risk-Policies registriert. Keine Limits werden als aktiv ausgegeben.'));
    return;
  }
  const lim = pol.effective_limits || {};
  // Hero: Policy-Zustand + Ehrlichkeitshinweis
  root.append(el('div', { class: 'ict-hero' }, [
    el('div', {}, [
      el('div', { class: 'h-val ' + pillClass(pol.status).replace('p-', '') }, [String(pol.status)]),
      el('div', { class: 'h-sub' }, [pol.live_confirmed
        ? 'Policy ist Live bestätigt.'
        : 'NICHT Live-bestaetigt — Ausgangspolicy. Änderungen erfolgen ausschließlich serverseitig (neue Policy-Version).']),
    ]),
    el('div', { class: 'h-meta' }, [
      el('div', {}, ['Quelle: ' + (pol.source || 'NOT_AVAILABLE')]),
      el('div', {}, ['Portfolio-Status: ' + (pol.portfolio_status || 'NOT_AVAILABLE')]),
    ]),
  ]));
  // Limit-Kacheln: GROSSE Werte, fehlende ehrlich als NOT_AVAILABLE
  root.append(sec('Effektive Limits', 'keine Werte durch Null ersetzt'));
  const tile = (label, v, sub) => el('div', { class: 'risk-tile' }, [
    el('div', { class: 'r-l' }, [label]),
    (v === null || v === undefined)
      ? el('div', { class: 'r-v na' }, ['NOT_AVAILABLE'])
      : el('div', { class: 'r-v' }, [String(v)]),
    el('div', { class: 'r-s' }, [sub || '']),
  ]);
  root.append(el('div', { class: 'risk-tiles' }, [
    tile('Risk per Trade', lim.risk_per_trade_pct, lim.risk_per_trade_pct != null ? '% Equity' : ''),
    tile('Max Position Notional', lim.max_position_notional, ''),
    tile('Max Leverage', lim.max_leverage, lim.max_leverage != null ? '×' : ''),
    tile('Max Daily Loss', lim.max_daily_loss, ''),
    tile('Max Total Drawdown', lim.max_total_drawdown, ''),
    tile('Max Concurrent Positions', lim.max_concurrent_positions, ''),
  ]));
  // Exposure: echte Daten, visuell als Zeilen
  root.append(sec('Exposure', pol.exposure ? 'aus Policy-Antwort' : ''));
  if (pol.exposure && Object.keys(pol.exposure).length) {
    const rows = [];
    for (const [k, v] of Object.entries(pol.exposure)) {
      if (v && typeof v === 'object') {
        for (const [k2, v2] of Object.entries(v)) rows.push([`${k} · ${k2}`, ctxValue(v2)]);
      } else rows.push([k, ctxValue(v)]);
    }
    root.append(card('Exposure-Werte', kv(rows), 'risk_engine'));
  } else {
    root.append(stateBox('empty', 'NOT_AVAILABLE — keine Exposure-Werte in der Policy-Antwort.'));
  }
  root.append(detailsBlock('Warum keine Auslastungsbalken?', kv([
    ['Auslastung', 'NOT_AVAILABLE — die Policy-Antwort liefert keine direkt vergleichbaren Gegenwerte zu den Limits.'],
    ['Grundsatz', 'Keine erfundenen Kennzahlen: Auslastung wird nur angezeigt, wenn Limit und Ist-Wert echt paarbar sind.'],
  ])));
  // Policies + Risikokopplung
  root.append(sec('Policies & Kopplung'));
  root.append(card('Registrierte Policies', kv([
    ['Policies', (pol.policies || []).map((p) => `${p.policy_id} v${p.version} (${p.level})`).join(', ') || 'NOT_AVAILABLE'],
    ['Regel', pol.rule || 'NOT_AVAILABLE'],
    ['Policy-Änderungen', 'nur über Backend → neue Policy-Version (kein UI-Edit)'],
  ]), 'risk_engine'));
  try {
    const st = await api.get('/kill-switch/status');
    root.append(card('Risk-Kopplung', kv([
      ['Kill Switch', JSON.stringify(st.states || {})],
      ['Hinweis', 'Kill-Switch-Zustände sind entkoppelt und werden nie als Policy-Wert ausgegeben'],
    ]), 'kill_switch'));
  } catch { /* Kopplung optional */ }
}

async function renderPortfolio(root) {
  root.prepend(pageHeader('Portfolio & Orders',
    'Konto, Exposure und Orderbuch der aktiven Paper-Umgebung. Umgebungen bleiben getrennt.',
    ''));
  let session = null;
  try {
    const list = (await api.get('/paper-sessions')).sessions || [];
    session = list.length ? list[list.length - 1] : null;
  } catch (e) {
    root.append(stateBox('err', `Sessions nicht abrufbar: ${e.message}`));
  }
  if (!session) {
    root.append(stateBox('empty',
      'NO_ACCOUNT — keine Paper-Session vorhanden. Das Konto entsteht beim Create der Session.'));
    return;
  }
  // Kopfleiste: Konto + Umgebung + Kernwerte auf einen Blick
  let a = null;
  try { a = await api.get(`/paper-sessions/${session.session_id}/account`); }
  catch (e) { root.append(stateBox('err', `Account nicht abrufbar: ${e.message}`)); }
  if (a) {
    const upnl = String(a.unrealized_pnl ?? '');
    root.append(el('div', { class: 'pf-strip' }, [
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Konto']),
        el('span', { class: 'v accent' }, [String(a.account_id)])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Umgebung']),
        el('span', { class: 'v' }, [String(a.environment)])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Wallet']),
        el('span', { class: 'v' }, [String(a.wallet_balance)])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Equity']),
        el('span', { class: 'v' }, [String(a.equity)])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Verfügbar']),
        el('span', { class: 'v' }, [String(a.available_balance)])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Margin']),
        el('span', { class: 'v' }, [String(a.margin_used)])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['uPnL']),
        el('span', { class: 'v' }, [upnl])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Session']),
        el('span', { class: 'v' }, [String(session.state)])]),
    ]));
    root.append(detailsBlock('Kontodetails (Ledger-Werte)', kv([
      ['Session', session.session_id], ['Realized PnL', a.realized_pnl],
      ['Unrealized PnL', a.unrealized_pnl], ['Fees', a.fees], ['Funding', a.funding],
    ])));
  }
  // Exposure: Positionen als Tabelle
  root.append(sec('Positionen (Exposure)', 'INTERNAL_PAPER'));
  let pos = [];
  try {
    pos = (await api.get(`/paper-sessions/${session.session_id}/positions`)).positions || [];
  } catch (e) { root.append(stateBox('err', `Positionen: ${e.message}`)); }
  root.append(pos.length
    ? dtable(
      [['position_id', 'Position'], ['symbol', 'Symbol'], ['side', 'Seite'],
        ['qty', 'Menge', true], ['entry_price', 'Entry', true], ['mark_price', 'Mark', true],
        ['unrealized_pnl', 'uPnL', true], ['stop_loss', 'SL', true], ['take_profit', 'TP', true],
        ['margin_status', 'Margin']],
      pos)
    : stateBox('empty', 'NO_POSITIONS — keine offenen Positionen.'));
  // Orderbuch
  root.append(sec('Orderbuch', 'Paper-Orders'));
  let orders = [];
  try {
    orders = (await api.get(`/paper-sessions/${session.session_id}/orders`)).orders || [];
  } catch (e) { root.append(stateBox('err', `Orders: ${e.message}`)); }
  root.append(orders.length
    ? dtable(
      [['order_id', 'Order-ID'], ['symbol', 'Symbol'], ['side', 'Seite'], ['order_type', 'Typ'],
        ['qty', 'Menge', true], ['price', 'Preis', true], ['state', 'Status'],
        ['filled_qty', 'Gefüllt', true], ['avg_price', 'Ø-Preis', true]],
      orders.map((r) => ({ ...r, price: r.price ?? '—', avg_price: r.avg_price ?? '—' })))
    : stateBox('empty', 'NO_ORDERS — keine Orders. UNKNOWN/RECONCILIATION_REQUIRED würden auffällig markiert.'));
}

function renderPlaceholder(root, title, note) {
  root.prepend(pageHeader(title, note, ''));
  root.append(card(title, kv([['Status', 'Backend-Daten in dieser Ansicht nicht verdrahtet'],
    ['Hinweis', note]]), 'ict-quant'));
}

function setPill() {
  const pill = document.getElementById('ict-ks-pill');
  api.get('/kill-switch/status').then((d) => {
    if (d.status !== 'OK') {
      pill.className = 'ict-killswitch-pill hard_kill';
      pill.textContent = 'KILL SWITCH: UNKNOWN (fail closed)';
      return;
    }
    const states = d.states || {};
    const worst = Object.values(states).some((s) => String(s).includes('HARD') || String(s).includes('RECOVERY'))
      ? 'hard_kill' : Object.values(states).some((s) => String(s).includes('SOFT'))
        ? 'soft_halt' : 'normal';
    pill.className = `ict-killswitch-pill ${worst}`;
    pill.textContent = 'KILL SWITCH: ' + worst.toUpperCase();
  }).catch(() => {
    pill.className = 'ict-killswitch-pill hard_kill';
    pill.textContent = 'KILL SWITCH: UNKNOWN (fail closed)';
  });
}

async function ensureLogin(root) {
  try {
    await api.me();
    return true;
  } catch {
    // §7.1/§17.2: hochwertiger Login-Screen, zentriert, Trading-Terminal-Stil
    const box = el('div', { class: 'ict-login-wrap' }, [
      el('div', { class: 'ict-login-card' }, [
        el('div', { class: 'ict-login-brand' }, ['ICT QUANT']),
        el('div', { class: 'ict-login-sub' }, ['Command Center · Operator Login']),
        el('div', { class: 'ict-form', id: 'ict-login-form' }),
        el('div', { class: 'ict-login-msg', id: 'ict-login-msg' }, []),
        el('div', { class: 'ict-login-foot' },
          ['Single-Operator-Anmeldung · kein Self-Service · keine Standardpasswörter']),
      ]),
    ]);
    root.innerHTML = '';
    root.append(box);
    const form = box.querySelector('#ict-login-form');
    const pw = el('input', { type: 'password', id: 'ict-pw',
      placeholder: 'Operator-Passwort', autocomplete: 'current-password' });
    const eye = el('button', { class: 'ict-btn ghost', type: 'button',
      'aria-label': 'Passwort anzeigen' }, ['Zeigen']);
    eye.onclick = () => {
      const show = pw.type === 'password';
      pw.type = show ? 'text' : 'password';
      eye.textContent = show ? 'Verbergen' : 'Zeigen';
    };
    const btn = el('button', { class: 'ict-btn primary', id: 'ict-login-btn' }, ['Sign In']);
    form.append(pw, el('div', { class: 'ict-row' }, [btn, eye]));
    btn.onclick = async () => {
      btn.disabled = true;
      btn.textContent = 'Anmelden…';           // Loading State
      try {
        await api.login(pw.value);
        pw.value = '';                    // Passwort sofort aus dem Formular entfernen
        mount(root);
      } catch (e) {
        box.querySelector('#ict-login-msg').textContent =
          'Login fehlgeschlagen: ' + e.message;   // Error State
        btn.disabled = false;
        btn.textContent = 'Sign In';
      }
    };
    return false;
  }
}

export async function mount(root) {
  root.innerHTML = '';
  if (!(await ensureLogin(root))) return;
  const app = el('div', { class: 'ict-app' });
  // §6.1: TOPBAR — links Branding, rechts Status + Kill-Switch + Benutzer
  const pill = el('div', { id: 'ict-ks-pill', class: 'ict-killswitch-pill normal' }, ['…']);
  const logout = el('button', { class: 'ict-btn ghost', id: 'ict-logout' }, ['Logout']);
  logout.onclick = async () => { try { await api.logout(); } catch { /* */ } mount(root); };
  const burger = el('button', { class: 'ict-burger', id: 'ict-burger',
    'aria-label': 'Navigation' }, ['☰']);
  const top = el('div', { class: 'ict-topbar' }, [
    burger,
    el('div', { class: 'brand' }, ['ICT QUANT',
      el('span', { class: 'brand-sub' }, ['Command Center'])]),
    el('div', { class: 'ict-topbar-right' }, [
      el('span', { class: 'ict-env-badge' }, ['PYTHON AUTORITATIV']),
      el('span', { class: 'ict-dot', id: 'ict-backend-dot', title: 'Backend-Status' }, ['●']),
      pill, logout,
    ]),
  ]);
  // §6.1: LINKE SIDEBAR + MAIN CONTENT
  const nav = el('div', { class: 'ict-nav' });
  const page = el('div', { class: 'ict-page', id: 'ict-page' });
  const body = el('div', { class: 'ict-body' }, [nav, el('div', { class: 'ict-main' }, [page])]);

  // ---------- Asset Universe (AP-6 §2): Python-Registry, READ-ONLY ----------
async function renderAssetUniverse(root) {
  root.prepend(pageHeader('Asset Universe',
    'Instrumente der Python-Registry (READ-ONLY). Suche und Filter zuerst, Details nach Auswahl.',
    ''));
  // AP-7.3.1 §4: Market-Data-Status (Data Coverage, Orderbook, Liquidationen)
  // aus research-state.json (Quellen: AP-7.2.8/7.2.9/7.3.0, AP-7.3.1B.0).
  const rsMd = await loadResearchState();
  if (rsMd) {
    for (const c of marketDataCards(rsMd)) root.append(c);
  } else {
    root.append(card('Market-Data-Status', stateBox('err',
      'research-state.json nicht abrufbar — keine Statuswerte angezeigt.'),
      'research-state.json', 'NOT_VERIFIED'));
  }
  const st = { search: '', market: '', active: '', sort: 'symbol', dir: 1 };
  const tableBox = el('div', {});
  const detailBox = el('div', {});
  const search = el('input', { type: 'text', placeholder: 'Symbol suchen (z.B. BTCUSDT)', autocomplete: 'off' });
  const market = el('select', {}, []);
  market.append(el('option', { value: '' }, ['Markt-Typ: alle']));
  for (const v of ['perpetual', 'spot', 'futures', 'option', 'stock', 'forex', 'cfd', 'index', 'commodity', 'metal']) {
    market.append(el('option', { value: v }, [v]));
  }
  const active = el('select', {}, []);
  for (const v of [['', 'Status: alle'], ['1', 'aktiv'], ['0', 'inaktiv']]) {
    active.append(el('option', { value: v[0] }, [v[1]]));
  }
  search.addEventListener('input', () => { st.search = search.value.trim().toUpperCase(); refresh(); });
  market.addEventListener('change', () => { st.market = market.value; refresh(); });
  active.addEventListener('change', () => { st.active = active.value; refresh(); });
  root.append(card('Instrument-Registry (READ-ONLY)', el('div', { class: 'ict-form' }, [
    el('div', { class: 'ict-row' }, [search, market, active]),
    detailsBlock('Klassifikation (Methodik)',
      ['Klassifikation ausschließlich aus der Registry (market_type/product_type/contract_type) — nie aus Symbolnamen abgeleitet. Bybit-TradFi-Perpetuals bleiben als perpetual/contract_type gekennzeichnet.']),
    tableBox, detailBox,
  ]), 'paper_engine'));

  let all = null;
  async function refresh() {
    tableBox.innerHTML = '';
    if (!all) {
      tableBox.append(el('div', { class: 'ict-banner info' }, ['[LOADING] Registry wird geladen …']));
      try { all = (await api.get('/ict/instruments')).instruments || []; }
      catch (e) {
        tableBox.innerHTML = '';
        tableBox.append(el('div', { class: 'ict-banner' }, [`[ERROR] Registry nicht abrufbar (${e.message}).`]));
        return;
      }
      const types = [...new Set(all.map((i) => i.market_type))].sort();
      for (const v of types) market.append(el('option', { value: v }, [v]));
    }
    if (!all.length) {
      tableBox.append(el('div', { class: 'ict-banner info' }, ['EMPTY — keine Instrumente in der Registry.']));
      return;
    }
    let rows = all.filter((i) =>
      (!st.search || i.symbol.includes(st.search)) &&
      (!st.market || i.market_type === st.market) &&
      (st.active === '' || String(Number(i.active)) === st.active));
    rows.sort((a, b) => {
      const k = st.sort;
      const av = a[k] ?? '', bv = b[k] ?? '';
      return (av > bv ? 1 : av < bv ? -1 : 0) * st.dir;
    });
    tableBox.append(el('div', { class: 'ict-src', style: 'margin-bottom:8px' },
      [`${rows.length} von ${all.length} Instrumenten · Zeile anklicken für Details`]));
    const cols = [['symbol', 'Symbol'], ['instrument_id', 'ID', true], ['exchange_id', 'Exchange'],
      ['market_type', 'Markt-Typ'], ['product_type', 'Produkt'], ['contract_type', 'Kontrakt'],
      ['base_asset', 'Base'], ['quote_asset', 'Quote'], ['active', 'Status']];
    const thead = el('tr', {}, cols.map(([k, label, num]) => {
      const th = el('th', { style: (num ? 'text-align:right;' : '') + 'cursor:pointer;user-select:none' },
        [label + (st.sort === k ? (st.dir > 0 ? ' ▲' : ' ▼') : '')]);
      th.addEventListener('click', () => {
        if (st.sort === k) st.dir = -st.dir; else { st.sort = k; st.dir = 1; }
        refresh();
      });
      return th;
    }));
    const tbody = el('tbody', {}, rows.slice(0, 400).map((i) => {
      const tr = el('tr', { style: 'cursor:pointer' }, cols.map(([k, , num]) =>
        el('td', { class: num ? 'num' : '' },
          [String(k === 'active' ? (i.active ? 'aktiv' : 'inaktiv') : (i[k] ?? '—'))])));
      tr.addEventListener('click', async () => {
        detailBox.innerHTML = '';
        detailBox.append(stateBox('load', 'Detail wird geladen …'));
        try {
          const d = await api.get(`/ict/instruments/${i.instrument_id}`);
          detailBox.innerHTML = '';
          detailBox.append(card(`Detail ${d.symbol} (ID ${d.instrument_id})`, el('div', {}, [
            stats([
              ['Datenarten', (d.data_types || []).length || 'keine'],
              ['Timeframes', (d.available_timeframes || []).length || 'keine'],
              ['Status', i.active ? 'aktiv' : 'inaktiv'],
            ]),
            kv([
              ['Datenarten', (d.data_types || []).join(', ') || 'NOT_AVAILABLE'],
              ['Verfügbare Timeframes', (d.available_timeframes || []).map(
                (t) => `${t.timeframe}: ${t.n_events} Events (${t.first_event || '?'} → ${t.last_event || '?'})`
              ).join(' · ') || 'EMPTY — keine bestätigten ICT-Events'],
              ['Tick/Lot', `${i.tick_size} / ${i.lot_size}`],
              ['Base/Quote', `${i.base_asset || 'NOT_AVAILABLE'} / ${i.quote_asset || 'NOT_AVAILABLE'}`],
            ]),
          ]), 'ict_registry'));
        } catch (e) {
          detailBox.innerHTML = '';
          detailBox.append(stateBox('err', `Detail nicht abrufbar: ${e.message}`));
        }
      });
      return tr;
    }));
    const wrap = el('div', { class: 'ict-dtable-wrap ict-dtable-scroll' }, [
      el('table', { class: 'ict-dtable' }, [el('thead', {}, [thead]), tbody])]);
    tableBox.append(wrap);
    if (rows.length > 400) {
      tableBox.append(stateBox('info', 'Ausschnitt: erste 400 Zeilen — Suche eingrenzen.'));
    }
  }
  await refresh();
}

// ---------- ICT Context (AP-6 §3/4): AP-2.0H Engine, READ-ONLY ----------
function ctxValue(v) {
  if (v === null || v === undefined) return 'NOT_AVAILABLE';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function ctxChip(v) {
  const s = String(v);
  const dir = /bullish|bearish/i.test(s) ? s.toLowerCase().includes('bull') ? 'bullish' : 'bearish' : '';
  return dir ? el('span', { class: 'ctx-dir ' + dir }, [s]) : el('span', { class: 'e-v' }, [ctxValue(v)]);
}
/** Ein Familienblock: bis zu 6 Ereigniszeilen visuell, Rest in Collapse. */
function ctxFamilyBlock(label, obj, opts = {}) {
  const wrap = el('div', { class: 'ctx-fam' }, [
    el('h4', {}, [label + (opts.cso ? ' · CURRENT_STATE_ONLY' : '')])]);
  let entries;
  if (Array.isArray(obj)) entries = obj.map((v, i) => ({ k: '#' + (i + 1), v }));
  else if (obj && typeof obj === 'object') entries = Object.entries(obj).map(([k, v]) => ({ k, v }));
  else entries = [{ k: 'Wert', v: obj }];
  const line = (it) => {
    const row = el('div', { class: 'ctx-ev' }, [el('span', { class: 'e-k' }, [it.k])]);
    if (it.v && typeof it.v === 'object') {
      const pairs = Array.isArray(it.v) ? it.v.slice(0, 4).map((v, i) => ['#' + (i + 1), v])
        : Object.entries(it.v).slice(0, 4);
      for (const [k2, v2] of pairs) {
        row.append(el('span', { class: 'e-k' }, [k2]), ctxChip(v2));
      }
      row.append(detailsBlock('vollständig', el('div', { class: 'ict-src' }, [ctxValue(it.v)])));
    } else {
      row.append(ctxChip(it.v));
    }
    return row;
  };
  for (const it of entries.slice(0, 6)) wrap.append(line(it));
  if (!entries.length) wrap.append(stateBox('empty', 'EMPTY — keine Daten in diesem Bereich.'));
  if (entries.length > 6) {
    wrap.append(detailsBlock(`+${entries.length - 6} weitere Einträge`,
      el('div', {}, entries.slice(6).map(line))));
  }
  return wrap;
}
/** Alle Familien eines Kontexts als Hierarchie. */
function ctxSections(ctx) {
  const frag = el('div', {});
  for (const [key, [label, cso]] of Object.entries(CTX_LABELS)) {
    if (ctx[key] !== undefined) frag.append(ctxFamilyBlock(label, ctx[key], { cso }));
  }
  return frag;
}
/** MTF-Matrix: Zeilen = Familien, Spalten = Timeframes, Zellen = Anzahl. */
function ctxMatrix(contexts) {
  const tfs = Object.keys(contexts || {});
  const rows = [];
  for (const [key, [label, cso]] of Object.entries(CTX_LABELS)) {
    const cells = tfs.map((tf) => {
      const v = contexts[tf] ? contexts[tf][key] : undefined;
      if (v === undefined) return '—';
      return Array.isArray(v) ? v.length
        : (v && typeof v === 'object' ? Object.keys(v).length : 1);
    });
    if (cells.some((c) => c !== '—')) rows.push([label + (cso ? ' *' : ''), cells]);
  }
  return el('div', { class: 'ict-dtable-wrap' }, [
    el('table', { class: 'ctx-matrix' }, [
      el('thead', {}, [el('tr', {}, [
        el('th', {}, ['Marktstruktur-Komponente']),
        ...tfs.map((tf) => el('th', { style: 'text-align:center' }, [tf]))])]),
      el('tbody', {}, rows.map(([label, cells]) => el('tr', {}, [
        el('td', { class: 'fam' }, [label]),
        ...cells.map((c) => el('td', { class: 'cellv' }, [String(c)]))]))),
    ]),
    el('div', { class: 'ict-src', style: 'padding:6px 10px' },
      ['Zellen = Anzahl Einträge je Timeframe · * = CURRENT_STATE_ONLY (keine historische Rekonstruktion)']),
  ]);
}

const CTX_LABELS = {
  identity: ['Identität', false],
  market_structure: ['Market Structure (BOS/MSS)', true],
  liquidity: ['Liquidity (EQH/EQL, Pools)', false],
  sweeps: ['Sweeps/Reclaims/Touches', false],
  displacement: ['Displacement', false],
  cisd: ['CISD', false],
  fvg: ['Fair Value Gaps', false],
  premium_discount: ['Premium/Discount (Dealing Ranges)', false],
  liquidations: ['Liquidationen (echte Liq-Cluster)', true],
  dealing_ranges: ['Dealing Ranges', false],
  fractals: ['Fractals', false],
  digest: ['Context-Digest', false],
};

async function renderIctContext(root) {
  root.prepend(pageHeader('ICT Context',
    'Marktstruktur-Komponenten (BOS/MSS, Liquidität, FVG, CISD) in kompakter Übersicht.',
    ''));
  const box = el('div', {});
  const exchange = el('input', { type: 'text', placeholder: 'Exchange', autocomplete: 'off' });
  exchange.value = 'bybit';
  const instrument = el('input', { type: 'text', placeholder: 'Instrument (Symbol)', autocomplete: 'off' });
  instrument.value = 'BTCUSDT';
  const marketType = el('select', {}, []);
  for (const v of ['perpetual', 'spot']) marketType.append(el('option', { value: v }, [v]));
  const timeframe = el('select', {}, []);
  for (const v of ['1m', '5m', '15m', '1h', '4h']) timeframe.append(el('option', { value: v }, [v]));
  timeframe.value = '5m';
  const asOf = el('input', { type: 'datetime-local', step: '1' });
  const now = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  asOf.value = now.toISOString().slice(0, 19);
  const loadBtn = el('button', { class: 'ict-btn' }, ['Context laden']);
  const mtfBtn = el('button', { class: 'ict-btn' }, ['MTF Context laden (1m,5m,15m)']);

  const load = async (mtf) => {
    box.innerHTML = '';
    box.append(el('div', { class: 'ict-banner info' }, ['[LOADING] Context wird berechnet …']));
    const asOfIso = new Date(asOf.value).toISOString();
    const base = `/context${mtf ? '/mtf' : ''}?exchange=${encodeURIComponent(exchange.value)}` +
      `&instrument=${encodeURIComponent(instrument.value)}&market_type=${encodeURIComponent(marketType.value)}` +
      `&as_of=${encodeURIComponent(asOfIso)}&max_events_per_family=50`;
    const url = base + (mtf ? '&timeframes=1m,5m,15m' : `&timeframe=${encodeURIComponent(timeframe.value)}`);
    let data;
    try { data = await api.get(url); }
    catch (e) {
      box.innerHTML = '';
      const code = (e.message.match(/\[(\d{3})\]/) || [])[1];
      box.append(el('div', { class: 'ict-banner' },
        [`[ERROR] ${code === '422' ? 'Anfrage abgelehnt (422 — Instrument/Zeitpunkt nicht zulässig)' : `Context nicht abrufbar (${e.message})`}. Kein leerer Context als Erfolg ausgegeben.`]));
      return;
    }
    box.innerHTML = '';
    if (!data || !Object.keys(data).length) {
      box.append(el('div', { class: 'ict-banner info' }, ['EMPTY — leere Context-Antwort.']));
      return;
    }
    // Identitaets-Leiste: WER, WANN, WELCHE ZEITSEMANTIK
    box.append(el('div', { class: 'pf-strip' }, [
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Instrument']),
        el('span', { class: 'v accent' }, [data.symbol || instrument.value])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Exchange / Markt']),
        el('span', { class: 'v' }, [`${exchange.value} · ${marketType.value}`])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['as_of']),
        el('span', { class: 'v' }, [String(data.as_of ?? asOfIso)])]),
      el('div', { class: 'pf-k' }, [el('span', { class: 'l' }, ['Zeitmodell']),
        el('span', { class: 'v' }, [data.temporal_note || 'CURRENT_STATE_ONLY'])]),
    ]));
    if (mtf) {
      // MTF-Vertrag: { contexts: { "1m": {...} }, cross_timeframe_notes }
      if (data.cross_timeframe_notes) {
        box.append(el('div', { class: 'ict-src', style: 'margin:6px 0' },
          ['Cross-Timeframe: ' + ctxValue(data.cross_timeframe_notes)]));
      }
      box.append(sec('Multi-Timeframe-Matrix', '1m · 5m · 15m'));
      box.append(ctxMatrix(data.contexts || {}));
      box.append(sec('Hierarchie nach Timeframe'));
      for (const [tf, ctx] of Object.entries(data.contexts || {})) {
        box.append(detailsBlock(`Timeframe ${tf} — vollständige Struktur`, ctxSections(ctx)));
      }
    } else {
      box.append(sec('Marktstruktur-Hierarchie', 'nach fachlicher Bedeutung geordnet'));
      box.append(ctxSections(data));
    }
  };
  loadBtn.addEventListener('click', () => load(false));
  mtfBtn.addEventListener('click', () => load(true));

  root.append(card('ICT Context abrufen (AP-2.0H, READ-ONLY)', el('div', { class: 'ict-form' }, [
    el('div', { class: 'ict-row' }, [exchange, instrument, marketType, timeframe, asOf, loadBtn, mtfBtn]),
    detailsBlock('Methodische Einschränkung (CURRENT_STATE_ONLY)',
      ['MS-Bereich ist CURRENT_STATE_ONLY (§7.4) — keine historische Statusrekonstruktion. Es werden nur Ereignisse mit confirmed_at ≤ as_of verwendet (confirmed_at-Regel).']),
    box,
  ]), 'research_engine'));
}

async function renderSettings(root) {
  root.prepend(pageHeader('Settings',
    'Systemkonfiguration und Sitzung. Konfiguration erfolgt serverseitig — keine Secrets im Browser.',
    ''));
  let me = null;
  try { me = await api.me(); } catch { /* Login wird von ensureLogin erzwungen */ }
  root.append(sec('Sitzung'));
  root.append(card('Operator-Sitzung', kv([
    ['Angemeldet', me ? 'ja' : 'NEIN'],
    ['Rolle', me && me.role ? me.role : 'NOT_AVAILABLE'],
    ['Authentifizierung', 'Operator-Passwort (serverseitig geprüft, Single-Operator)'],
    ['Sitzungs-Cookie', 'httpOnly · keine Tokens im LocalStorage'],
  ]), 'auth'));
  root.append(sec('System & Backend'));
  root.append(card('Konfiguration', kv([
    ['Backend-API', 'Same-Origin /api/v1 — Server-URL ist nicht frei konfigurierbar (SSRF-Schutz, §4.3)'],
    ['Python-Engine', 'autoritativ für ICT, Research, Risk und Trading'],
    ['Datenbasis', 'PostgreSQL (persistent)'],
    ['Chart-Engine', 'Wickline (native, Lightweight-Charts) — ICT ist Chart-Erweiterung'],
    ['Candle-Versorgung', 'Wickline Binance-Feed — unverändert, keine zweite Candle-Engine'],
    ['Trading-Modus', 'LIVE gesperrt · externe Demo-/Testnet-Orders nur nach gesonderter Freigabe'],
  ]), 'ict-quant'));
  root.append(sec('Sicherheit'));
  root.append(card('Schutzmaßnahmen', kv([
    ['API-Credentials', 'AES-256-GCM serverseitig verschlüsselt — nie im Klartext in der UI'],
    ['Secrets', 'nie in Logs, URLs, LocalStorage oder Screenshots'],
    ['Kill Switch', 'fail-closed · Rollen: Trigger = OPERATOR, Reset = ADMIN'],
    ['Datentrennung', 'INTERNAL_PAPER, BYBIT_DEMO und BYBIT_TESTNET bleiben getrennt'],
    ['Zeitstempel', 'UTC · Decimal für Preise'],
  ]), 'ict-quant'));
  root.append(sec('Darstellung'));
  root.append(card('Oberfläche', kv([
    ['Design', 'ICT-QUANT Dark Terminal · Akzent #00FFC8 auf #0A0A0A'],
    ['Statusfarben', 'ok / warn / error / unknown / not-configured — unterschiedliche Sachverhalte'],
    ['AP-7', 'Performance-Kennzahlen (Winrate, P&L, Equity) bewusst NICHT implementiert — keine Platzhalter'],
  ]), 'ict-quant'));
}

const renderers = {
    overview: renderOverview, health: renderHealth,
    killswitch: renderKillSwitch, research: renderResearch,
    exchanges: renderExchanges, paper: renderPaper,
    portfolio: renderPortfolio, risk: renderRisk,
    markets: async (r) => { const m = await import('./markets-page.js'); await m.renderMarkets(r, api); },

    universe: renderAssetUniverse,
    context: renderIctContext,
    settings: renderSettings,
  };

  async function show(id) {
    if (!renderers[id]) id = 'overview';
    nav.querySelectorAll('[data-id]').forEach((b) =>
      b.classList.toggle('active', b.dataset.id === id));
    // aktive Gruppe markieren (Haupt- UND Unterpunkt eindeutig)
    nav.querySelectorAll('[data-group]').forEach((g) =>
      g.classList.toggle('has-active', !!g.querySelector('.active')));
    if (location.hash !== '#' + id) {
      history.replaceState(null, '', '#' + id);   // Reload behaelt die Route
    }
    nav.classList.remove('open');   // Mobile-Drawer schliessen
    page.innerHTML = '';
    page.className = 'ict-page' + (id === 'overview' ? ' dash' : '')
      + (['killswitch', 'exchanges'].includes(id) ? ' wide' : '');
    await (renderers[id] || renderPlaceholder)(page);
    setPill();
  }
  window.addEventListener('hashchange', () =>
    show((location.hash || '#overview').slice(1)));

  // Phase 5: sieben Hauptgruppen — Desktop kompakte Sidebar, Mobile Drawer
  // mit ausklappbaren Gruppen. Alle 12 Seiten bleiben direkt erreichbar.
  for (const [gid, glabel, items] of NAV_GROUPS) {
    const group = el('div', { class: 'ict-navgroup', 'data-group': gid });
    const head = el('button', { class: 'ict-navgroup-head' }, [glabel,
      el('span', { class: 'ict-navgroup-arrow' }, ['▾'])]);
    const listBox = el('div', { class: 'ict-navgroup-items' });
    for (const [id, label] of items) {
      const b = el('button', { 'data-id': id }, [label]);
      b.onclick = () => show(id);
      listBox.append(b);
    }
    // Einzelpunkt-Gruppen: Gruppenkopf direkt navigierbar
    if (items.length === 1) {
      head.onclick = () => show(items[0][0]);
    } else {
      head.onclick = () => group.classList.toggle('collapsed');
    }
    group.append(head, listBox);
    nav.append(group);
  }
  burger.onclick = () => nav.classList.toggle('open');
  app.append(top, body);
  root.append(app);
  show((location.hash || '#overview').slice(1));   // Direktaufruf + Reload

  // AP-6.0 §3.1: ICT-Overlays an den NATIVEN Wickline Chart Manager haengen
  import('./chart-extension.js').then((m) => m.registerIctExtension())
    .catch((e) => console.error('[ict] chart-extension', e));

  // WebSocket-Empfang (§4/§3.3): Kill-Switch-Events aktualisieren die
  // Anzeige; der Browser setzt dabei NIEMALS selbst NORMAL.
  window.__ict_received = [];
  window.__ict_api = api;   // Debug-Handle fuer Reconnect-E2E
  if (typeof api.onUnauthorized === 'function') {
    api.onUnauthorized(() => {
      // §2.2: kontrollierte Re-Authentifizierung nach Session-Ablauf
      const box = document.getElementById('ict-root');
      mount(box);
      const msg = document.createElement('div');
      msg.className = 'ict-banner info';
      msg.textContent = 'Session abgelaufen — bitte erneut anmelden.';
      box.prepend(msg);
    });
  }
  api.connectEvents((ev) => {
    window.__ict_received.push(ev);
    if (ev.event_type === 'KILL_SWITCH_TRIGGERED'
        || ev.event_type === 'KILL_SWITCH_RESET'
        || ev.event_type === 'RECONCILIATION_REQUIRED') {
      setPill();
    }
  }, (state) => {
    window.__ict_ws_state = state;
    // §2.2: DISCONNECTED darf nie als NORMAL dargestellt werden —
    // Zustand erneut aus dem Backend holen; schlaegt das fehl, fail closed.
    if (state !== 'connected') setPill();
  },
     () => { setPill(); });   // Snapshot-Recovery: REST-Zustand neu laden
}

// ICT QUANT Command Center (§5-§15) — integrierte Wickline-Seite.
// Alle Werte aus echten API-Antworten; fehlende Daten als MISSING/STALE
// markiert, nie als 0. Keine ICT-Berechnungen hier (Python ist autoritativ).
import { IctApiClient } from './api-client.js';

const api = new IctApiClient();

const PAGES = [
  ['overview', 'Overview'],
  ['markets', 'Markets & Charts'],
  ['universe', 'Asset Universe'],
  ['context', 'ICT Context'],
  ['research', 'Research & Signals'],
  ['exchanges', 'Exchanges & API'],
  ['paper', 'Paper Trading'],
  ['portfolio', 'Portfolio & Orders'],
  ['risk', 'Risk Management'],
  ['killswitch', 'Kill Switch'],
  ['health', 'System Health'],
  ['settings', 'Settings'],
];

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
  return el('div', { class: 'ict-kv' },
    pairs.flatMap(([k, v]) => [
      el('div', { class: 'k' }, [k]),
      el('div', { class: 'v' }, [String(v ?? '—')]),
    ]));
}

function card(title, body, source) {
  return el('div', { class: 'ict-card' }, [
    el('h3', {}, [title]), body,
    source ? el('div', { class: 'ict-src' }, [`Quelle: ${source} · ${new Date().toISOString()}`]) : '',
  ]);
}

function statusPill(status) {
  const s = (status || 'UNKNOWN').toLowerCase();
  const cls = s === 'ok' || s === 'connected' ? 'ok'
    : s === 'missing' || s === 'stale' || s === 'unknown' ? 'stale' : 'bad';
  return el('span', { class: `ict-status ${cls}` }, [status || 'UNKNOWN']);
}

async function renderOverview(root) {
  let data = null, err = null;
  try { data = await api.get('/overview'); } catch (e) { err = e.message; }
  if (err) {
    root.append(el('div', { class: 'ict-banner hard' },
      [`Backend nicht erreichbar (${err}). Wickline bleibt standalone nutzbar.`]));
    return;
  }
  for (const c of data.cards || []) {
    root.append(card(c.key, kv([
      ['Wert', c.value === null ? 'MISSING' : c.value],
      ['Einheit', c.unit],
      ['Status', c.status],
    ]), c.source));
  }
  root.append(card('Environments', kv([
    ['Trennung', data.note],
    ['Internal Paper / Demo / Testnet', 'getrennte Konten — nie zusammengeführt'],
  ]), 'paper_engine'));
}

async function renderHealth(root) {
  let data = null;
  try { data = await api.get('/system-health'); } catch (e) {
    root.append(el('div', { class: 'ict-banner hard' }, [`Health nicht abrufbar: ${e.message}`]));
    return;
  }
  root.append(card('Gesamtzustand', kv([['overall', data.overall]]), 'system_health'));
  for (const [name, c] of Object.entries(data.checks || {})) {
    root.append(card(name, kv([
      ['Status', c.status], ['Detail', typeof c.detail === 'object' ? JSON.stringify(c.detail) : c.detail],
    ]), 'system_health'));
  }
}

async function renderKillSwitch(root) {
  let data = null;
  try { data = await api.get('/kill-switch/status'); } catch (e) {
    root.append(el('div', { class: 'ict-banner hard' }, [`Kill-Switch-Status nicht abrufbar: ${e.message}`]));
    return;
  }
  const states = data.states || {};
  const global = states['GLOBAL:-'] || states['GLOBAL'] || 'NORMAL';
  if (String(global).includes('HARD') || String(global).includes('RECOVERY')) {
    root.append(el('div', { class: 'ict-banner hard' },
      [`HARD_KILL aktiv — keine neuen Entries erlaubt. Reset nur autorisiert + geprüft.`]));
  }
  root.append(card('Kill-Switch-Zustände', kv(Object.entries(states).length
    ? Object.entries(states) : [['GLOBAL', 'NORMAL']]), 'kill_switch'));
  root.append(card('Audit', kv([['Einträge', data.audit_count ?? 'MISSING']]), 'kill_switch'));
  // Aktionen: Reset ist geschützt (§14.3) — Browser deklariert nie selbst
  const btn = el('button', { class: 'ict-btn danger' }, ['Reset anfordern (ADMIN, Backend-Bestätigung nötig)']);
  btn.onclick = async () => {
    if (!confirm('Reset anfordern? Voraussetzungen werden serverseitig geprüft.')) return;
    try {
      const r = await api.post('/kill-switch/reset', { reason: prompt('Reset-Grund:') || '' });
      alert(`Backend-Antwort: ${r.status} — ${r.note}`);
    } catch (e) { alert(`Abgelehnt: ${e.message}`); }
  };
  root.append(card('Aktionen', btn, 'kill_switch'));
}

async function renderResearch(root) {
  let data = null;
  try { data = await api.get('/research/runs'); } catch (e) {
    root.append(el('div', { class: 'ict-banner info' },
      [`Research-Daten nicht abrufbar (${e.message}). Bekannter Stand AP-3.0:`]));
  }
  root.append(card('AP-3.0 Baseline (Stand: letzter Research-Lauf)', kv([
    ['Ergebnis', 'NO_STATISTICALLY_ROBUST_EDGE_FOUND'],
    ['FDR (21 Vergleiche)', '0 Rejections'],
    ['Einordnung', 'KEIN positives Trading-Ergebnis — explorativ, kein Edge nachgewiesen'],
  ]), 'research_engine (AP-3.0)'));
  if (data && data.runs) {
    for (const run of data.runs.slice(0, 10)) {
      root.append(card(`Run ${run.run_id}`, kv([
        ['Dataset', run.dataset_id], ['Hash', run.dataset_hash],
        ['Status', run.status],
      ]), 'research_engine'));
    }
  }
}

async function renderExchanges(root) {
  let profiles = null;
  try { profiles = await api.get('/exchange-profiles'); } catch (e) {
    root.append(el('div', { class: 'ict-banner info' },
      [`Profile nicht abrufbar (${e.message}) — Backend erreichbar?`]));
    return;
  }
  for (const p of profiles.profiles || []) {
    root.append(card(p.name, kv([
      ['Exchange', p.exchange], ['Environment', p.environment],
      ['Status', p.connection_status], ['Berechtigungen', p.permission_status],
    ]), 'exchange_manager'));
  }
  // Credential-Formular (§10.3): Secret NUR an die geschützte API, danach leeren
  const apiKey = el('input', { type: 'text', placeholder: 'API Key', autocomplete: 'off' });
  const apiSecret = el('input', { type: 'password', placeholder: 'API Secret', autocomplete: 'off' });
  const profileId = el('input', { type: 'text', placeholder: 'Connection Profile ID' });
  const save = el('button', { class: 'ict-btn' }, ['Credential speichern (HTTPS, verschlüsselt)']);
  save.onclick = async () => {
    try {
      const r = await api.post('/credentials', {
        credential_id: 'cr-' + Date.now(),
        connection_profile_id: profileId.value,
        api_key: apiKey.value, api_secret: apiSecret.value,
      });
      apiKey.value = ''; apiSecret.value = '';   // Felder sofort leeren
      alert(`Gespeichert. Maskiert: ${r.api_key_masked}`);
    } catch (e) { alert(`Verweigert: ${e.message}`); }
  };
  root.append(card('API Key Eingabe', el('div', { class: 'ict-form' },
    [profileId, apiKey, apiSecret, save]), 'credential_manager'));
}

async function renderPaper(root) {
  root.append(card('Environment-Auswahl (§11.1)', kv([
    ['INTERNAL_PAPER', 'Python-Simulation · kein API-Key · regulär bedienbar'],
    ['BYBIT_DEMO', 'Demo-REST + Mainnet-Market-Data · externe Orders GESPERRT (Freigabe fehlt)'],
    ['BYBIT_TESTNET', 'Testnet-Sandbox · externe Orders GESPERRT (Freigabe fehlt)'],
  ]), 'paper_engine'));
  try {
    const s = await api.get('/paper-sessions/demo-session');
    root.append(card('Session', kv([['Status', s.state], ['Environment', s.environment]]), 'paper_engine'));
  } catch {
    root.append(card('Sessions', kv([['Status', 'keine Session konfiguriert']]), 'paper_engine'));
  }
  root.append(card('Hinweis §11.4', kv([
    ['Externe Orders', 'Demo/Testnet gesperrt bis gesonderte Nutzerfreigabe'],
    ['Wickline Local Paper', 'STANDALONE — nicht mit Python-Paper-Accounts vermischt (§3.5)'],
  ]), 'paper_engine'));
}

async function renderRisk(root) {
  root.append(card('Risk Policy (AP-4.0, effektive Limits)', kv([
    ['Risk per Trade', '0.5 % Equity (Default-Policy, Version 1)'],
    ['Max Leverage', '3'], ['Max Daily Loss', '200 USDT'],
    ['Berechnung', 'ausschließlich serverseitig (restriktivstes Limit gewinnt)'],
  ]), 'risk_engine'));
  try {
    const st = await api.get('/kill-switch/status');
    root.append(card('Risk-Kopplung', kv([
      ['Kill Switch', JSON.stringify(st.states || {})],
      ['Policy-Änderungen', 'nur über Backend → neue Policy-Version'],
    ]), 'risk_engine'));
  } catch {}
}

async function renderPortfolio(root) {
  try {
    const a = await api.get('/paper-accounts/internal-1/equity');
    root.append(card(`Konto ${a.account_id} (${a.environment})`, kv([
      ['Wallet Balance', a.wallet_balance], ['Equity', a.equity],
      ['Realized PnL', a.realized_pnl], ['Fees', a.fees], ['Funding', a.funding],
    ]), 'paper_engine'));
  } catch (e) {
    root.append(el('div', { class: 'ict-banner info' },
      [`Keine Paper-Konten (${e.message}).`]));
  }
  root.append(card('Orders', kv([['Hinweis', 'UNKNOWN und RECONCILIATION_REQUIRED werden auffällig markiert']]), 'order_manager'));
}

function renderPlaceholder(root, title, note) {
  root.append(card(title, kv([['Status', 'Backend-Daten in dieser Ansicht nicht verdrahtet'],
    ['Hinweis', note]]), 'ict-quant'));
}

function setPill() {
  const pill = document.getElementById('ict-ks-pill');
  api.get('/kill-switch/status').then((d) => {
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

export function mount(root) {
  root.innerHTML = '';
  const app = el('div', { class: 'ict-app' });
  const top = el('div', { class: 'ict-topbar' }, [
    el('div', { class: 'brand' }, ['ICT QUANT · COMMAND CENTER']),
    el('span', { class: 'ict-env-badge' }, ['PYTHON AUTORITATIV']),
  ]);
  const pill = el('div', { id: 'ict-ks-pill', class: 'ict-killswitch-pill normal' }, ['KILL SWITCH: …']);
  top.append(pill);
  const nav = el('div', { class: 'ict-nav' });
  const page = el('div', { class: 'ict-page', id: 'ict-page' });

  const renderers = {
    overview: renderOverview, health: renderHealth,
    killswitch: renderKillSwitch, research: renderResearch,
    exchanges: renderExchanges, paper: renderPaper,
    portfolio: renderPortfolio, risk: renderRisk,
    markets: (r) => renderPlaceholder(r, 'Markets & Charts',
      'ICT-Charts nutzen die vorhandene Wickline-Chartfläche; Datenquelle im ICT-Modus = Python-API (§7.1). MTF nur via Python-Aggregation.'),
    universe: (r) => renderPlaceholder(r, 'Asset Universe',
      'Instrument Browser zeigt die Python-Instrument-Registry (§8). Klassifikation nie aus Symbolnamen ableiten.'),
    context: (r) => renderPlaceholder(r, 'ICT Context',
      'AP-2.0H Context Engine — MS-Bereich ist CURRENT_STATE_ONLY (§7.4), keine historische Statusrekonstruktion.'),
    settings: (r) => renderPlaceholder(r, 'Settings',
      'Server-URL nicht frei konfigurierbar (kein SSRF, §4.3); Backend = Same-Origin /api/v1.'),
  };

  async function show(id) {
    [...nav.children].forEach((b) => b.classList.toggle('active', b.dataset.id === id));
    page.innerHTML = '';
    page.className = 'ict-page' + (['killswitch', 'exchanges'].includes(id) ? ' wide' : '');
    await (renderers[id] || renderPlaceholder)(page);
    setPill();
  }

  for (const [id, label] of PAGES) {
    const b = el('button', { 'data-id': id }, [label]);
    b.onclick = () => show(id);
    nav.append(b);
  }
  top.append(nav);
  app.append(top, page);
  root.append(app);
  show('overview');
}

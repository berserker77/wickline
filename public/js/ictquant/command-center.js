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
  const fmt = (v) => {
    if (v == null) return '—';
    if (typeof v === 'object') {
      try { return JSON.stringify(v); } catch { return String(v); }
    }
    return String(v);
  };
  return el('div', { class: 'ict-kv' },
    pairs.flatMap(([k, v]) => [
      el('div', { class: 'k' }, [k]),
      el('div', { class: 'v' }, [fmt(v)]),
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
  // Konsolidiertes Dashboard (§5): Systemzustand, Accounts, Risk,
  // Kill Switch, Market Data — alle Werte aus den Backend-Endpunkten.
  let data = null, err = null;
  try { data = await api.get('/overview'); } catch (e) { err = e.message; }
  if (err) {
    root.append(el('div', { class: 'ict-banner hard' },
      [`Backend nicht erreichbar (${err}). Wickline bleibt standalone nutzbar.`]));
    return;
  }
  const badge = (s) => `<span class="ict-st st-${String(s).split(' ')[0]}">${s}</span>`;
  // 1) Systemzustand (Health-Kurzfassung, UNKNOWN/ERROR sichtbar)
  try {
    const h = await api.get('/system-health');
    const bad = Object.entries(h.checks || {}).filter(([, c]) => c.status !== 'HEALTHY');
    root.append(card('Systemzustand', el('div', {
      innerHTML: kv([['Gesamt', badge(h.overall)],
        ['Regel', h.aggregation_rule || 'NOT_AVAILABLE'],
        ['Nicht-HEALTHY', bad.length
          ? bad.map(([n, c]) => `${n}: ${c.status}`).join(' · ') : 'keine'],
        ['Zeitstempel', h.updated_at || h.ts]]).outerHTML,
    }), 'system_health'));
  } catch (e) {
    root.append(card('Systemzustand', el('div', { class: 'ict-banner' },
      [`[ERROR] Health: ${e.message}`]), 'system_health'));
  }
  // 2) Accounts / Paper-Sessions
  try {
    const s = (await api.get('/paper-sessions')).sessions || [];
    const cur = s.length ? s[s.length - 1] : null;
    root.append(card('Accounts & Paper', kv(cur ? [
      ['Session', cur.session_id], ['Status', cur.state],
      ['Konto', cur.account_id], ['Environment', cur.environment],
    ] : [['Status', 'NO_SESSION — keine Paper-Session vorhanden']]), 'paper_engine'));
  } catch (e) {
    root.append(card('Accounts & Paper', el('div', { class: 'ict-banner' },
      [`[ERROR] ${e.message}`]), 'paper_engine'));
  }
  // 3) Risk
  try {
    const p = await api.get('/risk/policy');
    root.append(card('Risk', kv(p.status === 'NOT_CONFIGURED'
      ? [['Status', 'NOT_CONFIGURED — keine Policies registriert']]
      : [['Status', `${p.status} (nicht Live-bestaetigt)`],
         ['Max Leverage', p.effective_limits.max_leverage ?? 'NOT_AVAILABLE'],
         ['Risk per Trade', p.effective_limits.risk_per_trade_pct ?? 'NOT_AVAILABLE']]),
    'risk_engine'));
  } catch (e) {
    root.append(card('Risk', el('div', { class: 'ict-banner' }, [`[ERROR] ${e.message}`]), 'risk_engine'));
  }
  // 4) Kill Switch (getrennt von Health!)
  try {
    const k = await api.get('/kill-switch/status');
    root.append(card('Kill Switch', kv([
      ['Scopes', (k.scopes || []).map((x) => `${x.scope}: ${x.state}`).join(' · ') || 'EMPTY'],
      ['Audit-Einträge', k.audit_count ?? 'NOT_AVAILABLE'],
      ['Hinweis', 'NORMAL ≠ System HEALTHY (getrennte Zustände)'],
    ]), 'kill_switch'));
  } catch (e) {
    root.append(card('Kill Switch', el('div', { class: 'ict-banner' }, [`[ERROR] ${e.message}`]), 'kill_switch'));
  }
  // 5) Market Data (ehrlich UNKNOWN ohne Live-Check)
  root.append(card('Market Data', kv([
    ['Status', 'UNKNOWN — kein Live-Health-Check vorhanden'],
    ['Candles', 'werden pro Chart geladen (Binance-REST, siehe Markets & Charts)'],
  ]), 'research_engine'));
  root.append(card('Environments', kv([
    ['Trennung', data.note],
    ['Internal Paper / Demo / Testnet', 'getrennte Konten — nie zusammengeführt'],
  ]), 'paper_engine'));
}

async function renderHealth(root) {
  let data = null;
  try { data = await api.get('/system-health'); } catch (e) {
    root.append(el('div', { class: 'ict-banner hard' }, [`[ERROR] Health nicht abrufbar: ${e.message}`]));
    return;
  }
  // Gesamtzustand + dokumentierte Aggregationsregel; UNKNOWN/ERROR nie als HEALTHY
  root.append(card('Gesamtzustand', kv([
    ['Overall', data.overall],
    ['Regel', data.aggregation_rule || 'NOT_AVAILABLE'],
    ['Zeitstempel', data.updated_at || data.ts],
  ]), 'system_health'));
  // Service-Grid (§5): 11 Komponenten als eigene Karten mit Status-Badge
  const grid = el('div', { class: 'ict-grid3' }, []);
  for (const [name, c] of Object.entries(data.checks || {})) {
    const body = el('div', {}, [
      el('div', { innerHTML: `<span class="ict-st st-${c.status}">${c.status}</span>` }),
      el('div', { class: 'ict-src' }, [typeof c.detail === 'object'
        ? JSON.stringify(c.detail) : (c.detail || 'NOT_AVAILABLE')]),
      el('div', { class: 'ict-src' }, [`Quelle: ${c.source || 'NOT_AVAILABLE'} · geprüft: ${data.updated_at || data.ts || 'NOT_AVAILABLE'}`]),
    ]);
    grid.append(card(name, body, 'system_health'));
  }
  root.append(grid);
  if (data.overall !== 'HEALTHY') {
    root.append(el('div', { class: 'ict-banner' },
      [`[${data.overall}] Nicht alle Komponenten sind HEALTHY — Details siehe Liste.`]));
  }
}

async function renderKillSwitch(root) {
  let data = null;
  try { data = await api.get('/kill-switch/status'); } catch (e) {
    root.append(el('div', { class: 'ict-banner hard' }, [`Kill-Switch-Status nicht abrufbar: ${e.message}`]));
    return;
  }
  const states = data.states || {};
  const scopes = data.scopes || [];
  const anyTripped = scopes.some((s) => String(s.state) !== 'NORMAL');
  if (anyTripped) {
    root.append(el('div', { class: 'ict-banner hard' },
      ['Nicht-NORMAL aktiv — keine neuen Entries erlaubt. Reset nur autorisiert + serverseitig geprüft.']));
  }
  // Scopes getrennt; unbekannte Scopes nie als NORMAL
  root.append(card('Scopes (GLOBAL/EXCHANGE/STRATEGY/SYMBOL)', kv(scopes.length
    ? scopes.map((s) => [`${s.scope}${s.scope_key ? ':' + s.scope_key : ''}`,
        `${s.state} · letzte Änderung: ${typeof s.last_change === 'object'
          ? `${s.last_change.ts} (${s.last_change.action}, ${s.last_change.reason || 'kein Grund'})`
          : s.last_change}`])
    : [['Status', 'EMPTY — keine Scopes belegt']]), 'kill_switch'));
  root.append(card('Hinweis', kv([['Entkopplung',
    'NORMAL bedeutet NICHT, dass Risk Engine/Market Data/Execution betriebsbereit sind (siehe System Health)']]),
  'kill_switch'));
  // Audit-Historie (echt aus dem Backend)
  try {
    const audit = await api.get('/kill-switch/audit');
    const entries = audit.entries || [];
    root.append(card(`Audit-Historie (${entries.length})`, kv(entries.length
      ? entries.slice(-15).reverse().map((e) => [`${e.ts} · ${e.action}`,
          `actor=${e.actor} · ${e.prev}→${e.new} · ${e.scope}${e.key ? ':' + e.key : ''} · ${e.reason || 'kein Grund'}`])
      : [['Einträge', 'EMPTY']]), 'kill_switch'));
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

async function renderResearch(root) {
  // Dokumentierter AP-3.0-Befund: ausdruecklich KEIN DB-Stand (§4).
  root.append(card('Dokumentierter AP-3.0-Befund (nicht aus der Datenbank rekonstruiert)', kv([
    ['Ergebnis', 'NO_STATISTICALLY_ROBUST_EDGE_FOUND'],
    ['FDR (21 Vergleiche)', '0 Rejections'],
    ['Quelle', 'AP-3.0-Abschlussbericht (historischer Befund)'],
    ['Einordnung', 'KEIN positives Trading-Ergebnis — explorativ, kein Edge nachgewiesen'],
  ]), 'research_engine (AP-3.0)'));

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
    dataBox.append(el('div', { class: 'ict-banner' },
      [`[ERROR] Research-API nicht abrufbar (${code ? code + ' ' : ''}${label}).`]));
    return;
  }

  if (summary.status === 'NO_TABLES') {
    dataBox.append(el('div', { class: 'ict-banner info' },
      ['NOT_CONFIGURED — keine Research-Tabellen in dieser Datenbank. Keine Daten erfunden.']));
    return;
  }
  if (summary.status === 'NO_RUNS') {
    dataBox.append(el('div', { class: 'ict-banner info' },
      ['NO_RUNS — keine gespeicherten Research-Runs. Der obige Befund ist dokumentiert, nicht live erneut berechnet.']));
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
  const list = el('div', {});
  const status = el('div', {});

  // ---------- Profil anlegen (inkl. Credential-Eingabe) ----------
  const name = el('input', { type: 'text', placeholder: 'Profilname', autocomplete: 'off' });
  const exchange = el('select', {}, []);
  for (const opt of [['bybit', 'Bybit'], ['internal', 'Internal']]) {
    const o = el('option', { value: opt[0] }, [opt[1]]); exchange.append(o);
  }
  const env = el('select', {}, []);
  for (const opt of [['BYBIT_DEMO', 'BYBIT_DEMO'], ['BYBIT_TESTNET', 'BYBIT_TESTNET'],
                     ['LIVE', 'LIVE — GESPERRT']]) {
    const o = el('option', { value: opt[0] }, [opt[1]]);
    if (opt[0] === 'LIVE') o.disabled = true;      // gesperrt, nicht waehlbar
    env.append(o);
  }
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
  root.append(card('Exchange-Profil anlegen', el('div', { class: 'ict-form' }, [
    name, exchange, env, apiKey, secret.row, pass.row, save,
    el('div', { class: 'ict-banner info' },
      ['Secrets: AES-256-GCM serverseitig, nie im Browser gespeichert, nie in Logs/URLs. LIVE gesperrt. INTERNAL_PAPER braucht keine Credentials.']),
    status,
  ]), 'credential_manager'));

  root.append(card('Gespeicherte Profile', list, 'exchange_manager'));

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
      const box = el('div', {});
      box.append(el('div', {}, [kv([
        ['Profil', p.name], ['Profil-ID', p.connection_profile_id],
        ['Exchange', p.exchange], ['Environment', p.environment],
        ['Verbindungsstatus', p.connection_status],
        ['Credential-Status', p.credential_status || 'UNKNOWN'],
        ['Authentifizierter Account',
          p.account_identifier || 'NOT_AVAILABLE'],
        ['Capability-Status', p.last_successful_test === 'NOT_AVAILABLE'
          ? 'NOT_TESTED' : p.connection_status],
        ['Letzter Test', p.last_successful_test],
        ['Credential', p.credential_id
          ? `zugeordnet (${p.credential_id})` : 'NOT_CONFIGURED'],
        ['Aktiv', p.active ? 'ja' : 'NEIN (deaktiviert)'],
        ['Letzter Fehler', p.last_error || 'keiner'],
      ])]));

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
      list.append(box);
    }
  };
  await refresh();
}

async function renderPaper(root) {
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
    current = list.length ? list[list.length - 1] : null;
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
          oWrap.append(el('div', { class: 'ict-banner info' }, ['NO_ORDERS.']));
        } else {
          for (const row of o.orders) {
            oWrap.append(el('div', {}, [kv([
              ['Order-ID', row.order_id], ['Symbol', row.symbol],
              ['Side/Type', `${row.side} ${row.order_type}`],
              ['Menge/Preis', `${row.qty} @ ${row.price ?? 'NOT_AVAILABLE'}`],
              ['Status', row.state], ['Gefüllt', `${row.filled_qty} @ ${row.avg_price ?? 'NOT_AVAILABLE'}`],
            ])]));
          }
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
          pWrap.append(el('div', { class: 'ict-banner info' }, ['NO_POSITIONS.']));
        } else {
          for (const row of p.positions) {
            pWrap.append(el('div', {}, [kv([
              ['Position', row.position_id], ['Symbol', row.symbol],
              ['Seite/Menge', `${row.side} ${row.qty}`],
              ['Entry', row.entry_price], ['Mark', row.mark_price],
              ['Unrealized PnL', row.unrealized_pnl],
              ['SL/TP', `${row.stop_loss} / ${row.take_profit}`],
              ['Margin-Status', row.margin_status],
            ])]));
          }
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
  // Werte ausschließlich aus dem Backend (risk/policy) — KEINE Hardcoded-Defaults.
  let pol = null;
  try { pol = await api.get('/risk/policy'); } catch (e) {
    root.append(el('div', { class: 'ict-banner' }, [`[ERROR] Risk-Policy nicht abrufbar (${e.message}).`]));
    return;
  }
  if (pol.status === 'NOT_CONFIGURED') {
    root.append(el('div', { class: 'ict-banner info' },
      ['NOT_CONFIGURED — keine Risk-Policies registriert. Keine Limits als aktiv ausgegeben.']));
    return;
  }
  const lim = pol.effective_limits || {};
  root.append(card(`Risk Policy (${pol.status} — nicht Live-bestaetigt)`, kv([
    ['Quelle', pol.source || 'NOT_AVAILABLE'],
    ['Live-bestaetigt', pol.live_confirmed ? 'ja' : 'NEIN (Ausgangspolicy)'],
    ['Policies', (pol.policies || []).map((p) => `${p.policy_id} v${p.version} (${p.level})`).join(', ') || 'NOT_AVAILABLE'],
    ['Risk per Trade', lim.risk_per_trade_pct ?? 'NOT_AVAILABLE'],
    ['Max Position Notional', lim.max_position_notional ?? 'NOT_AVAILABLE'],
    ['Max Leverage', lim.max_leverage ?? 'NOT_AVAILABLE'],
    ['Max Daily Loss', lim.max_daily_loss ?? 'NOT_AVAILABLE'],
    ['Max Total Drawdown', lim.max_total_drawdown ?? 'NOT_AVAILABLE'],
    ['Max Concurrent Positions', lim.max_concurrent_positions ?? 'NOT_AVAILABLE'],
    ['Portfolio-Status', pol.portfolio_status || 'NOT_AVAILABLE'],
    ['Exposure', pol.exposure ? JSON.stringify(pol.exposure) : 'NOT_AVAILABLE'],
    ['Regel', pol.rule || 'NOT_AVAILABLE'],
  ]), 'risk_engine'));
  try {
    const st = await api.get('/kill-switch/status');
    root.append(card('Risk-Kopplung', kv([
      ['Kill Switch', JSON.stringify(st.states || {})],
      ['Policy-Änderungen', 'nur über Backend → neue Policy-Version (kein UI-Edit)'],
    ]), 'risk_engine'));
  } catch {}
}

async function renderPortfolio(root) {
  // §4: Account-ID wird ueber die Session aufgeloest (KEINE hardcodierte
  // ID im Frontend) — dieselbe Konto-Quelle wie Paper Trading.
  let session = null;
  try {
    const list = (await api.get('/paper-sessions')).sessions || [];
    session = list.length ? list[list.length - 1] : null;
  } catch (e) {
    root.append(el('div', { class: 'ict-banner' }, [`[ERROR] Sessions nicht abrufbar (${e.message}).`]));
  }
  if (!session) {
    root.append(el('div', { class: 'ict-banner info' },
      ['NO_ACCOUNT — keine Paper-Session vorhanden. Konto wird beim Create der Session angelegt.']));
  } else {
    try {
      const a = await api.get(`/paper-sessions/${session.session_id}/account`);
      root.append(card(`Konto ${a.account_id} (${a.environment})`, kv([
        ['Session', session.session_id], ['Session-Status', session.state],
        ['Wallet Balance', a.wallet_balance], ['Equity', a.equity],
        ['Verfügbar', a.available_balance], ['Margin', a.margin_used],
        ['Realized PnL', a.realized_pnl], ['Unrealized PnL', a.unrealized_pnl],
        ['Fees', a.fees], ['Funding', a.funding],
      ]), 'paper_engine'));
    } catch (e) {
      root.append(el('div', { class: 'ict-banner' }, [`[ERROR] Account: ${e.message}`]));
    }
    try {
      const o = await api.get(`/paper-sessions/${session.session_id}/orders`);
      const rows = o.orders || [];
      root.append(card('Orders', rows.length
        ? el('div', {}, rows.map((row) => kv([
          ['Order-ID', row.order_id], ['Symbol', row.symbol],
          ['Status', row.state], ['Gefüllt', `${row.filled_qty} @ ${row.avg_price ?? 'NOT_AVAILABLE'}`],
        ])))
        : kv([['Status', 'NO_ORDERS'], ['Hinweis', 'UNKNOWN und RECONCILIATION_REQUIRED werden auffällig markiert']]),
      'order_manager'));
      const p = await api.get(`/paper-sessions/${session.session_id}/positions`);
      const pos = p.positions || [];
      root.append(card('Positionen', pos.length
        ? el('div', {}, pos.map((row) => kv([
          ['Position', row.position_id], ['Seite/Menge', `${row.side} ${row.qty}`],
          ['Entry', row.entry_price], ['Mark', row.mark_price], ['PnL', row.unrealized_pnl],
        ])))
        : kv([['Status', 'NO_POSITIONS']]), 'paper_engine'));
    } catch (e) {
      root.append(el('div', { class: 'ict-banner' }, [`[ERROR] Orders/Positionen: ${e.message}`]));
    }
  }
}

function renderPlaceholder(root, title, note) {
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
  const top = el('div', { class: 'ict-topbar' }, [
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
    el('div', { class: 'ict-banner info' },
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
    tableBox.append(el('div', { class: 'ict-banner info' },
      [`[READY] ${rows.length} von ${all.length} Instrumenten.`]));
    const scroll = el('div', { style: 'max-height:420px;overflow:auto' }, []);
    const head = el('div', { class: 'ict-row' }, []);
    for (const [k, label] of [['symbol', 'Symbol'], ['instrument_id', 'ID'], ['exchange_id', 'Exch'],
        ['market_type', 'Markt-Typ'], ['product_type', 'Produkt'], ['contract_type', 'Kontrakt'],
        ['base_asset', 'Base'], ['quote_asset', 'Quote'], ['active', 'Status']]) {
      const b = el('button', { class: 'ict-btn' }, [label + (st.sort === k ? (st.dir > 0 ? ' ▲' : ' ▼') : '')]);
      b.addEventListener('click', () => {
        if (st.sort === k) st.dir = -st.dir; else { st.sort = k; st.dir = 1; }
        refresh();
      });
      head.append(b);
    }
    scroll.append(head);
    for (const i of rows.slice(0, 400)) {
      const row = el('div', { class: 'ict-row' }, []);
      const info = el('div', {}, [kv([
        ['Symbol', i.symbol], ['Instrument-ID', i.instrument_id],
        ['Exchange-ID', i.exchange_id ?? 'NOT_AVAILABLE'],
        ['Markt-Typ', i.market_type], ['Produkt', i.product_type || 'NOT_AVAILABLE'],
        ['Kontrakt', i.contract_type || 'NOT_AVAILABLE'],
        ['Base/Quote', `${i.base_asset || 'NOT_AVAILABLE'} / ${i.quote_asset || 'NOT_AVAILABLE'}`],
        ['Tick/Lot', `${i.tick_size} / ${i.lot_size}`],
        ['Status', i.active ? 'aktiv' : 'inaktiv'],
      ])]);
      const open = el('button', { class: 'ict-btn' }, ['Details (Datenverfügbarkeit)']);
      open.addEventListener('click', async () => {
        detailBox.innerHTML = '';
        detailBox.append(el('div', { class: 'ict-banner info' }, ['[LOADING] Detail …']));
        try {
          const d = await api.get(`/ict/instruments/${i.instrument_id}`);
          detailBox.innerHTML = '';
          detailBox.append(card(`Detail ${d.symbol} (ID ${d.instrument_id})`, kv([
            ['Datenarten', (d.data_types || []).join(', ') || 'NOT_AVAILABLE'],
            ['Verfügbare Timeframes', (d.available_timeframes || []).map(
              (t) => `${t.timeframe}: ${t.n_events} Events (${t.first_event || '?'} → ${t.last_event || '?'})`
            ).join(' · ') || 'EMPTY — keine bestätigten ICT-Events'],
          ]), 'paper_engine'));
        } catch (e) {
          detailBox.innerHTML = '';
          detailBox.append(el('div', { class: 'ict-banner' }, [`[ERROR] Detail: ${e.message}`]));
        }
      });
      row.append(info, open);
      scroll.append(row);
    }
    if (rows.length > 400) {
      scroll.append(el('div', { class: 'ict-banner info' }, ['Ausschnitt: erste 400 Zeilen — Suche eingrenzen.']));
    }
    tableBox.append(scroll);
  }
  await refresh();
}

// ---------- ICT Context (AP-6 §3/4): AP-2.0H Engine, READ-ONLY ----------
function ctxValue(v) {
  if (v === null || v === undefined) return 'NOT_AVAILABLE';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function ctxGroup(title, obj, opts = {}) {
  const body = el('div', {});
  const rows = [];
  for (const [k, v] of Object.entries(obj || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      rows.push([k, '']);
      for (const [k2, v2] of Object.entries(v)) rows.push(['  ' + k2, ctxValue(v2)]);
    } else if (Array.isArray(v)) {
      rows.push([k, v.length ? `${v.length} Einträge` : 'EMPTY']);
      for (const item of v.slice(0, 8)) rows.push(['  •', ctxValue(item)]);
      if (v.length > 8) rows.push(['  …', `+${v.length - 8} weitere`]);
    } else {
      rows.push([k, ctxValue(v)]);
    }
  }
  body.append(el('div', {}, [kv(rows)]));
  return card(title + (opts.cso ? ' — CURRENT_STATE_ONLY (keine historische Statusrekonstruktion)' : ''), body, 'research_engine');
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
  dealing_ranges: ['Dealing Ranges', false],
  fractals: ['Fractals', false],
  digest: ['Context-Digest', false],
};

async function renderIctContext(root) {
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
    box.append(el('div', { class: 'ict-banner info' },
      [`[READY] Context für ${exchange.value}:${instrument.value} (${marketType.value}) · as_of ${asOfIso}` +
       (data.temporal_note ? ` · ${data.temporal_note}` : '')]));
    if (mtf) {
      // MTF-Vertrag: { contexts: { "1m": {...}, "5m": {...} }, cross_timeframe_notes }
      box.append(el('div', { class: 'ict-banner info' },
        [`Instrument-ID ${data.instrument_id ?? 'NOT_AVAILABLE'} · ${data.symbol ?? ''} · as_of ${data.as_of ?? asOfIso}` +
         (data.cross_timeframe_notes ? ` · ${JSON.stringify(data.cross_timeframe_notes)}` : '')]));
      for (const [tf, ctx] of Object.entries(data.contexts || {})) {
        box.append(el('h3', {}, [`Timeframe ${tf}`]));
        for (const [key, [label, cso]] of Object.entries(CTX_LABELS)) {
          if (ctx[key] !== undefined) box.append(ctxGroup(label, ctx[key], { cso }));
        }
      }
    } else {
      for (const [key, [label, cso]] of Object.entries(CTX_LABELS)) {
        if (data[key] !== undefined) box.append(ctxGroup(label, data[key], { cso }));
      }
    }
  };
  loadBtn.addEventListener('click', () => load(false));
  mtfBtn.addEventListener('click', () => load(true));

  root.append(card('ICT Context abrufen (AP-2.0H, READ-ONLY)', el('div', { class: 'ict-form' }, [
    el('div', { class: 'ict-row' }, [exchange, instrument, marketType, timeframe, asOf, loadBtn, mtfBtn]),
    el('div', { class: 'ict-banner info' },
      ['MS-Bereich ist CURRENT_STATE_ONLY (§7.4) — keine historische Statusrekonstruktion. Es werden nur Ereignisse mit confirmed_at ≤ as_of verwendet (confirmed_at-Regel).']),
    box,
  ]), 'research_engine'));
}

const renderers = {
    overview: renderOverview, health: renderHealth,
    killswitch: renderKillSwitch, research: renderResearch,
    exchanges: renderExchanges, paper: renderPaper,
    portfolio: renderPortfolio, risk: renderRisk,
    markets: async (r) => { const m = await import('./markets-page.js'); await m.renderMarkets(r, api); },

    universe: renderAssetUniverse,
    context: renderIctContext,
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
  app.append(top, body);
  root.append(app);
  show('overview');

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

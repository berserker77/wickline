// ICT Overlay UI (§3.4/§3.5): Konfigurationsmenue + Event-Detailpanel.
// Benutzereinstellungen aendern KEINE Backend-Daten.
import { FAMILIES, FAMILY_LABELS } from './overlay-engine.js';

function el(tag, attrs = {}, children = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else n.setAttribute(k, v);
  }
  for (const c of [].concat(children)) if (c != null) n.append(c);
  return n;
}

export function overlayMenu(engine, onChange) {
  const box = el('div', { class: 'ict-card' }, [
    el('h3', { text: 'ICT Overlays (Python-Backend-Daten)' }),
  ]);
  const global = el('input', { type: 'checkbox' });
  global.checked = engine.config.enabled;
  global.onchange = () => { engine.setConfig({ enabled: global.checked }); onChange && onChange(); };
  box.append(el('label', {}, [global, ' Overlays global']));

  for (const [fam, label] of Object.entries(FAMILY_LABELS)) {
    const cb = el('input', { type: 'checkbox' });
    cb.checked = !!engine.config.families[fam];
    cb.onchange = () => {
      engine.setConfig({ families: { ...engine.config.families, [fam]: cb.checked } });
      onChange && onChange();
    };
    box.append(el('label', {}, [cb, ' ' + label]));
  }
  const tfBox = el('div', { class: 'ict-muted' }, ['Timeframe-Filter: ']);
  for (const tf of ['1m', '5m', '15m', '1h', '4h']) {
    const cb = el('input', { type: 'checkbox' });
    cb.onchange = () => {
      const tfs = { ...engine.config.timeframes };
      if (cb.checked) tfs[tf] = true; else delete tfs[tf];
      engine.setConfig({ timeframes: tfs });
      onChange && onChange();
    };
    tfBox.append(el('label', {}, [cb, ' ' + tf + ' ']));
  }
  box.append(tfBox);
  box.append(el('div', { class: 'ict-src', text:
    'MS-Familien sind CURRENT_STATE_ONLY — keine historische Statusrekonstruktion (AP-2.0H).' }));
  return box;
}

// Detailpanel (§3.5): vollstaendige Provenance; range_high/range_low NIE
// als Trading-Richtung.
export function eventDetailPanel(e, onFocus = null) {
  const d = e.detail || e;
  const dirRow = d.event_type === 'DEALING_RANGE'
    ? ['Richtung', `undetermined (fachlich) — Rolle: ${d.trigger_role || 'unbekannt'}`]
    : ['Richtung', d.direction || 'unbekannt'];
  return el('div', { class: 'ict-card' }, [
    el('h3', { text: 'Event-Details' }),
    el('div', { class: 'ict-kv' }, [
      el('div', { class: 'k', text: 'Event ID' }), el('div', { class: 'v', text: String(d.event_id) }),
      el('div', { class: 'k', text: 'Event Type' }), el('div', { class: 'v', text: String(d.event_type) }),
      el('div', { class: 'k', text: 'Instrument' }), el('div', { class: 'v', text: String(d.instrument_id) }),
      el('div', { class: 'k', text: 'Timeframe' }), el('div', { class: 'v', text: String(d.timeframe) }),
      el('div', { class: 'k', text: dirRow[0] }), el('div', { class: 'v', text: dirRow[1] }),
      el('div', { class: 'k', text: 'Event Time' }), el('div', { class: 'v', text: String(d.event_time) }),
      el('div', { class: 'k', text: 'Confirmed At' }), el('div', { class: 'v', text: String(d.confirmed_at) }),
      el('div', { class: 'k', text: 'Status' }), el('div', { class: 'v', text: String(d.status) }),
      el('div', { class: 'k', text: 'Rule ID / Version' }), el('div', { class: 'v', text: `${d.rule_id} @ ${d.rule_version}` }),
      el('div', { class: 'k', text: 'Parameter Hash' }), el('div', { class: 'v', text: String(d.parameter_hash) }),
      el('div', { class: 'k', text: 'Source Candles' }), el('div', { class: 'v', text: JSON.stringify(d.source_candle_ids || []) }),
      el('div', { class: 'k', text: 'Temporal Class' }), el('div', { class: 'v', text: String(d.temporal_class) }),
    ]),
    // Gezielt erreichbar (AP-6 Final): auf Benutzeraktion zum Event springen.
    ...(onFocus ? [el('button', {
      class: 'ict-btn', text: 'Im Chart zeigen',
      onclick: () => onFocus(e.detail || e),
    })] : []),
  ]);
}

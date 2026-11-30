// ICT QUANT API Client (§17.1) — Auth, Session, Normalisierung, Fehler,
// Timeouts, Retry NUR bei sicheren GETs, Correlation IDs, WS-Events.
// KEINE Exchange-Credentials aus dem Browser; keine private
// Exchange-Kommunikation in JavaScript.
export class IctApiClient {
  constructor(base = '/api/v1') {
    this.base = base;
    this.csrf = null;
    this.role = null;
    this.connected = false;
    this.lastError = null;
  }

  async _req(method, path, body, { retry = false } = {}) {
    const cid = Math.random().toString(36).slice(2, 10);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(this.base + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          'X-Request-Id': cid,
          ...(this.csrf ? { 'X-CSRF-Token': this.csrf } : {}),
        },
        credentials: 'same-origin',   // sichere Same-Origin-Cookies
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        const text = await res.text();
        let detail = `HTTP ${res.status}`;
        try {
          const j = JSON.parse(text);
          if (j && j.detail) detail = String(j.detail).slice(0, 200);
        } catch { /* kein JSON (z.B. HTML-Fehlerseite) -> Statuscode */ }
        this.lastError = { status: res.status, detail, cid };
        if (retry && res.status >= 500) return this._req(method, path, body);
        throw new Error(detail);
      }
      this.connected = true;
      return res.json();
    } catch (e) {
      clearTimeout(timer);
      if (e.name === 'AbortError') this.lastError = { status: 0, detail: 'timeout', cid };
      this.connected = false;
      throw e;
    }
  }

  get(path) { return this._req('GET', path, null, { retry: true }); }
  post(path, body) { return this._req('POST', path, body); }

  async login(password) {
    const r = await this.post('/auth/login', { password });
    this.csrf = r.csrf_token;
    this.role = r.role;
    return r;
  }

  async logout() {
    await this.post('/auth/logout', {});
    this.csrf = null; this.role = null;
  }

  async me() {
    const r = await this.get('/auth/me');
    this.csrf = r.csrf_token; this.role = r.role;
    return r;
  }

  // WS-Events (§17.2): nach Reconnect zuerst REST-Zustand laden
  connectEvents(onEvent, onStatus) {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/api/v1/events`);
    const seen = new Set();
    ws.onmessage = (m) => {
      try {
        const ev = JSON.parse(m.data);
        const id = ev.seq ?? ev.ts + ev.event_type;
        if (seen.has(id)) return;   // doppelte Events ignorieren
        seen.add(id);
        if (seen.size > 500) seen.clear();
        onEvent && onEvent(ev);
      } catch {}
    };
    ws.onclose = () => onStatus && onStatus('disconnected');
    ws.onopen = () => onStatus && onStatus('connected');
    this._ws = ws;
    return ws;
  }
}

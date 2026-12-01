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
    // 60s: READ-Only-Abfragen gegen die Produktions-DB koennen ohne
    // zusaetzliche Indizes langsam sein (z. B. /ict/events 1m ≈ 18s).
    // Bekannte Einschraenkung, in der Doku dokumentiert.
    const timer = setTimeout(() => ctrl.abort(), 60000);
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
        if (res.status === 401 && this._onUnauthorized) {
          try { this._onUnauthorized(); } catch { /* */ }
        }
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
  patch(path, body) { return this._req('PATCH', path, body); }
  delete(path) { return this._req('DELETE', path, null); }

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

  /** Session-Verlust (401) melden — UI fuehrt kontrollierte Re-Auth durch. */
  onUnauthorized(fn) { this._onUnauthorized = fn; }

  // WS-Events (§4.4): Heartbeat, Reconnect mit Backoff, Duplicate
  // Detection, Sequence-Validation, Snapshot-Recovery nach Reconnect.
  connectEvents(onEvent, onStatus, onSnapshotNeeded) {
    if (this._ws) { try { this._ws.close(); } catch {} }  // keine Listener-Leaks
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const seen = new Set();
    let lastSeq = 0, attempts = 0, closedByUser = false;
    let heartbeatTimer = null;

    const connect = () => {
      const ws = new WebSocket(`${proto}://${location.host}/api/v1/events`);
      this._ws = ws;
      let wasOpen = false;
      ws.onopen = () => {
        wasOpen = true;
        attempts = 0;
        onStatus && onStatus('connected');
        // Nach Reconnect: autoritativen REST-Snapshot anfordern (§4.4)
        if (lastSeq > 0 && onSnapshotNeeded) onSnapshotNeeded();
        clearInterval(heartbeatTimer);
        heartbeatTimer = setInterval(() => {
          if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'ping' }));
        }, 25000);
      };
      ws.onmessage = (m) => {
        try {
          const ev = JSON.parse(m.data);
          if (ev.event_type === 'HEARTBEAT') return;
          const id = ev.seq ?? ev.ts + ev.event_type;
          if (seen.has(id)) return;              // Duplikate ignorieren
          if (ev.seq != null && ev.seq < lastSeq) return;  // veraltet
          if (ev.seq != null && lastSeq && ev.seq > lastSeq + 50) {
            // Event-Luecke: neuen REST-Snapshot anfordern (§4.4)
            onSnapshotNeeded && onSnapshotNeeded();
          }
          if (ev.seq != null) lastSeq = ev.seq;
          seen.add(id);
          if (seen.size > 500) seen.clear();
          onEvent && onEvent(ev);
        } catch {}
      };
      ws.onclose = (event) => {
        clearInterval(heartbeatTimer);
        onStatus && onStatus('disconnected');
        // 4401/4403 = Auth/Origin abgelehnt: Session tot -> kontrollierte
        // Re-Auth statt endloser Reconnect-Versuche (§2.2)
        if (event && (event.code === 4401 || event.code === 4403)) {
          closedByUser = true;
          if (this._onUnauthorized) { try { this._onUnauthorized(); } catch {} }
          return;
        }
        // Handshake nie offen: Server lehnt per HTTP 403 ab (tote Session)
        // oder Server weg. Per REST unterscheiden (§2.2).
        if (!wasOpen && !closedByUser) {
          fetch('/api/v1/auth/me', { credentials: 'same-origin' })
            .then((r) => {
              if (r.status === 401) {
                closedByUser = true;
                if (this._onUnauthorized) { try { this._onUnauthorized(); } catch {} }
              } else if (!closedByUser) {
                const delay = Math.min(30000, 1000 * 2 ** attempts);
                attempts += 1;
                setTimeout(connect, delay);
              }
            })
            .catch(() => {
              if (!closedByUser) {
                const delay = Math.min(30000, 1000 * 2 ** attempts);
                attempts += 1;
                setTimeout(connect, delay);
              }
            });
          return;
        }
        if (!closedByUser) {
          // Backoff: 1s, 2s, 4s … max 30s
          const delay = Math.min(30000, 1000 * 2 ** attempts);
          attempts += 1;
          setTimeout(connect, delay);
        }
      };
      ws.onerror = () => { try { ws.close(); } catch {} };
    };
    connect();
    return { close: () => { closedByUser = true; clearInterval(heartbeatTimer); try { this._ws.close(); } catch {} } };
  }
}

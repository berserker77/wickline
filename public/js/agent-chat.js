/* ICT QUANT — Zentraler Agent-Chat (Bubble-Overlay)
 * Eine Schnittstelle fuer Dashboard (ictquant.html) und Charting (index.html):
 * POST /api/agent/chat — identische Decision-/Risk-/Execution-Architektur.
 * CSP-safe: externe Datei, keine Inline-Skripte.
 * Rendert strukturierte Karten (View-Objekte) statt Roh-JSON.
 */
(function () {
  "use strict";
  if (window.__ictAgentChatLoaded) return;
  window.__ictAgentChatLoaded = true;

  function surface() {
    return /ictquant/i.test(location.pathname) ? "dashboard" : "wickline";
  }

  function context() {
    var g = window.__ictContext || {};
    var params = new URLSearchParams(location.search);
    return {
      instrument: g.instrument || params.get("symbol") || params.get("instrument") || null,
      timeframe: g.timeframe || params.get("tf") || params.get("interval") || null
    };
  }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "\u0026amp;")
      .replace(/</g, "\u0026lt;")
      .replace(/>/g, "\u0026gt;")
      .replace(/"/g, "\u0026quot;");
  }

  var css = `
#ict-agent-bubble{position:fixed;right:18px;bottom:18px;width:52px;height:52px;border-radius:50%;
  background:linear-gradient(135deg,#1d5c8f,#2c8fd6);color:#fff;border:0;cursor:pointer;z-index:99999;
  display:flex;align-items:center;justify-content:center;font-size:22px;box-shadow:0 6px 18px rgba(20,120,200,.45)}
#ict-agent-bubble:hover{filter:brightness(1.12)}
#ict-agent-panel{position:fixed;right:18px;bottom:80px;width:540px;max-width:94vw;height:580px;max-height:74vh;
  background:#0e1626;border:1px solid #24405e;border-radius:14px;z-index:99999;display:none;
  flex-direction:column;font:13px/1.5 -apple-system,Segoe UI,sans-serif;color:#dbe7f3;box-shadow:0 18px 50px rgba(0,0,0,.6)}
#ict-agent-panel.open{display:flex}
.ict-ag-head{padding:11px 15px;border-bottom:1px solid #22344d;font-weight:700;display:flex;
  justify-content:space-between;align-items:center;letter-spacing:.2px}
.ict-ag-head .dot{width:8px;height:8px;border-radius:50%;background:#2ecc71;display:inline-block;margin-right:7px}
.ict-ag-close{cursor:pointer;color:#7fa8cf;font-size:15px;padding:2px 6px;border-radius:6px}
.ict-ag-close:hover{background:#1c2c44}
.ict-ag-msgs{flex:1;overflow-y:auto;padding:13px;display:flex;flex-direction:column;gap:10px}
.ict-ag-msg{padding:9px 12px;border-radius:11px;max-width:94%;white-space:pre-wrap;word-break:break-word}
.ict-ag-user{background:#1d3b5e;align-self:flex-end;border-bottom-right-radius:3px}
.ict-ag-bot{background:#141f33;align-self:flex-start;border:1px solid #22344d;border-bottom-left-radius:3px}
.ict-ag-src{font-size:10.5px;color:#61809f;margin-top:7px;border-top:1px solid #1d2c42;padding-top:5px}
.ict-ag-input{display:flex;gap:8px;padding:11px;border-top:1px solid #22344d}
.ict-ag-input textarea{flex:1;resize:none;height:38px;background:#132032;color:#d7e6f5;border:1px solid #2c4a6e;
  border-radius:9px;padding:8px 11px;font:inherit}
.ict-ag-input textarea:focus{outline:none;border-color:#2c8fd6}
.ict-ag-input button{background:linear-gradient(135deg,#1d5c8f,#2c8fd6);color:#fff;border:0;border-radius:9px;
  padding:0 16px;cursor:pointer;font:inherit;font-weight:600}
.ict-ag-input button:disabled{opacity:.5}
/* ---- Karten ---- */
.ict-card{border:1px solid #24405e;border-radius:11px;overflow:hidden;background:#111c2e}
.ict-card-head{padding:9px 12px;display:flex;justify-content:space-between;align-items:center;
  font-weight:700;font-size:13.5px;color:#fff}
.ict-card-head .pill{font-size:10.5px;font-weight:700;padding:2px 9px;border-radius:20px;letter-spacing:.4px}
.ict-dec-LONG .ict-card-head{background:linear-gradient(90deg,#0f6b3f,#16a34a)}
.ict-dec-SHORT .ict-card-head{background:linear-gradient(90deg,#8f2020,#dc2626)}
.ict-dec-WAIT .ict-card-head{background:linear-gradient(90deg,#8a5a10,#d97706)}
.ict-dec-OTHER .ict-card-head{background:linear-gradient(90deg,#1d4f7c,#2c7ab8)}
.ict-dec-LONG .pill{background:#0c4a2c;color:#7ff0b0}
.ict-dec-SHORT .pill{background:#5c1616;color:#ffb3b3}
.ict-dec-WAIT .pill{background:#5c3d08;color:#ffd88f}
.ict-dec-OTHER .pill{background:#123a5c;color:#a8d8ff}
.ict-kpi{display:flex;flex-wrap:wrap;gap:6px;padding:10px 12px 2px}
.ict-kpi span{background:#16243a;border:1px solid #24405e;border-radius:8px;padding:3px 9px;font-size:11px;color:#9fc4e8}
.ict-kpi span b{color:#e8f2fb;font-weight:600}
.ict-sec{padding:9px 12px;border-top:1px solid #16243a}
.ict-sec:first-of-type{border-top:0}
.ict-sec h4{margin:0 0 6px;font-size:10.5px;text-transform:uppercase;letter-spacing:.7px;color:#6f92b5;font-weight:700;display:flex;align-items:center;gap:6px}
.ict-sec h4::before{content:"";width:3px;height:11px;background:#2c7ab8;border-radius:2px;flex:none}
.ict-sec ul{margin:0;padding-left:15px}
.ict-sec li{margin:2px 0;font-size:12px;color:#c9dcf0}
.ict-lv{display:flex;align-items:center;gap:7px;font-size:12px;margin:3px 0;color:#c9dcf0}
.ict-lv i{width:8px;height:8px;border-radius:2px;display:inline-block;flex:none}
.ict-lv .sup i{background:#16a34a}
.ict-lv .res i{background:#dc2626}
.ict-lv .tf{color:#61809f;font-size:10.5px}
.ict-box{margin:6px 12px 10px;padding:8px 10px;border-radius:9px;font-size:11.5px;line-height:1.5}
.ict-box-ai{background:#12203a;border:1px solid #23406b;color:#b8d4f2}
.ict-box-vibe{background:#1a1b2e;border:1px solid #322c5e;color:#c3bdf0}
.ict-box b{color:#eaf3fc}
.ict-kv{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;padding:10px 12px;font-size:12px}
.ict-kv .k{color:#6f92b5}
.ict-kv .v{color:#e8f2fb;font-weight:600}
.ict-order-ok .ict-card-head{background:linear-gradient(90deg,#0f6b3f,#16a34a)}
.ict-order-err .ict-card-head{background:linear-gradient(90deg,#8f2020,#dc2626)}
.ict-table{width:calc(100% - 24px);margin:8px 12px 12px;border-collapse:collapse;font-size:11.5px}
.ict-table th{color:#6f92b5;text-align:left;font-size:10px;text-transform:uppercase;letter-spacing:.5px;
  padding:4px 6px;border-bottom:1px solid #24405e}
.ict-table td{padding:5px 6px;border-bottom:1px solid #1a2a3f;color:#c9dcf0}
.ict-table td.ict-pos{color:#2ecc71;font-weight:600}
.ict-table td.ict-neg{color:#ff6b6b;font-weight:600}
`;
  var style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  var bubble = document.createElement("div");
  bubble.id = "ict-agent-bubble";
  bubble.title = "ICT QUANT Agent";
  bubble.textContent = "\u{1F916}";

  var panel = document.createElement("div");
  panel.id = "ict-agent-panel";
  panel.innerHTML =
    '<div class="ict-ag-head"><span><span class="dot"></span>ICT QUANT Agent</span>' +
    '<span class="ict-ag-close">\u2715</span></div>' +
    '<div class="ict-ag-msgs"></div>' +
    '<div class="ict-ag-input"><textarea placeholder="Frage oder Trade-Auftrag \u2026"></textarea>' +
    '<button>Senden</button></div>';

  document.body.appendChild(bubble);
  document.body.appendChild(panel);

  var msgs = panel.querySelector(".ict-ag-msgs");
  var input = panel.querySelector("textarea");
  var send = panel.querySelector("button");

  function add(role, text) {
    var d = document.createElement("div");
    d.className = "ict-ag-msg " + (role === "user" ? "ict-ag-user" : "ict-ag-bot");
    d.textContent = text;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    return d;
  }

  function decClass(v) {
    return "ict-dec-" + (["LONG", "SHORT", "WAIT"].indexOf(v) >= 0 ? v : "OTHER");
  }

  function kpiRow(k) {
    var out = [];
    if (k.last !== undefined && k.last !== null) out.push("Kurs <b>" + esc(k.last) + "</b>");
    if (k.change_24h_pct !== undefined && k.change_24h_pct !== null) {
      var c = Number(k.change_24h_pct);
      out.push("24h <b style='color:" + (c >= 0 ? "#2ecc71" : "#ff6b6b") + "'>" +
        (c >= 0 ? "+" : "") + c.toFixed(2) + "%</b>");
    }
    if (k.trend_1h) out.push("1h-Trend <b>" + esc(k.trend_1h) + "</b>");
    if (k.low_48h && k.high_48h) out.push("48h <b>" + esc(k.low_48h) + "\u2013" + esc(k.high_48h) + "</b>");
    return out.length ? '<div class="ict-kpi"><span>' + out.join("</span><span>") + "</span></div>" : "";
  }

  function sparkline(vals) {
    if (!vals || vals.length < 2) return "";
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var span = (max - min) || 1;
    var W = 300, H = 54;
    var pts = vals.map(function (v, i) {
      var x = (i / (vals.length - 1)) * W;
      var y = H - ((v - min) / span) * (H - 10) - 5;
      return x.toFixed(1) + "," + y.toFixed(1);
    });
    var up = vals[vals.length - 1] >= vals[0];
    var color = up ? "#2ecc71" : "#ff6b6b";
    var area = "0," + H + " " + pts.join(" ") + " " + W + "," + H;
    return '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" ' +
      'style="width:100%;height:56px;display:block;margin:6px 0 2px">' +
      '<polygon points="' + area + '" fill="' + color + '" fill-opacity="0.13"/>' +
      '<polyline points="' + pts.join(" ") + '" fill="none" stroke="' + color +
      '" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>';
  }

  function liqMapSvg(liq, last) {
    if (!liq || !liq.levels || !liq.levels.length) return "";
    var lv = liq.levels;
    var price = Number(last || (lv[0] && (lv[0].zone_low + lv[0].zone_high) / 2));
    if (!price || !isFinite(price)) return "";
    var vals = [price];
    lv.forEach(function (l) { vals.push(l.zone_low, l.zone_high); });
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var pad = (max - min) * 0.12 || price * 0.002;
    min -= pad; max += pad;
    var W = 300, H = 118;
    function y(p) { return 8 + (1 - (p - min) / (max - min)) * (H - 20); }
    var s = '<svg viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none" ' +
      'style="width:100%;height:118px;display:block;margin:4px 0 2px">';
    lv.forEach(function (l) {
      var col = l.kind === "BSL" ? "#ff6b6b" : "#2ecc71";
      var y1 = y(l.zone_high), y2 = y(l.zone_low);
      s += '<rect x="70" y="' + y1.toFixed(1) + '" width="170" height="' +
        Math.max(3, y2 - y1).toFixed(1) + '" fill="' + col +
        '" fill-opacity="0.30" rx="2"/>' +
        '<text x="246" y="' + ((y1 + y2) / 2 + 3).toFixed(1) +
        '" font-size="9" fill="' + col + '">' + esc(l.kind) + " " +
        esc(String(l.zone_low)) + "\u2013" + esc(String(l.zone_high)) + "</text>";
    });
    var yp = y(price);
    s += '<line x1="60" y1="' + yp.toFixed(1) + '" x2="240" y2="' + yp.toFixed(1) +
      '" stroke="#e8f2fb" stroke-width="1.4" stroke-dasharray="5,3"/>' +
      '<text x="4" y="' + (yp + 3).toFixed(1) +
      '" font-size="10" fill="#e8f2fb">Kurs ' + esc(String(price)) + "</text>";
    s += "</svg>";
    var real = liq.realized || {};
    var head = '<div class="ict-sec" style="padding-bottom:0"><h4>' +
      "Liquidation-Karte</h4></div>";
    var foot = "";
    if (real.minutes_with_events) {
      foot = '<div class="ict-sec" style="padding-top:0;font-size:11px;' +
        'color:#8fb4d8">24h realisiert: Long ' +
        esc(String(real.long_liq_volume)) + " / Short " +
        esc(String(real.short_liq_volume)) + " \u00b7 Netto-Druck: " +
        ((real.net_pressure || 0) > 0 ? "Short-Seite" : "Long-Seite") +
        "</div>";
    }
    return head + s + foot;
  }

  function analysisCard(v) {
    var h = '<div class="ict-card ' + decClass(v.decision) + '">' +
      '<div class="ict-card-head"><span>' + esc(v.instrument) + '</span>' +
      '<span class="pill">' + esc(v.decision || v.decision_label || "") + '</span></div>';
    h += kpiRow(v.kpi || {});
    h += sparkline(v.kpi && v.kpi.sparkline);
    h += liqMapSvg(v.liq, v.kpi && v.kpi.last);
    if (v.reasons && v.reasons.length) {
      h += '<div class="ict-sec"><h4>Warum</h4><ul>' +
        v.reasons.map(function (r) {
          return "<li>" + esc(String(r).replace(/\s*—?\s*FAIL CLOSED\.?/g, "")) + "</li>";
        }).join("") + "</ul></div>";
    }
    if (v.levels && v.levels.length) {
      h += '<div class="ict-sec"><h4>Wichtige Marken</h4>' +
        v.levels.map(function (l) {
          var cls = /unterst/i.test(l.name) ? "sup" : "res";
          return '<div class="ict-lv ' + cls + '"><i></i>' + esc(l.name) + " " +
            esc(l.range) + ' <span class="tf">' + esc(l.tf) + "</span></div>";
        }).join("") + "</div>";
    }
    if (v.candlesticks && v.candlesticks.length) {
      h += '<div class="ict-sec"><h4>Candlestick-Muster</h4>' +
        v.candlesticks.map(function (c) {
          var col = c.direction === "bullish" ? "#2ecc71"
            : c.direction === "bearish" ? "#ff6b6b" : "#d97706";
          return '<div class="ict-lv"><i style="background:' + col + '"></i>' +
            esc(c.kind) + ' <span class="tf">' + esc(c.timeframe) +
            "</span></div>";
        }).join("") + "</div>";
    }
    if (v.sentiment && v.sentiment.length) {
      h += '<div class="ict-box ict-box-vibe"><b>Markt-Stimmung</b> ' +
        "(Polymarket, nur Kontext)<br>" +
        v.sentiment.map(function (s) {
          return "\u2022 " + esc(s.question) + " \u2014 Yes " +
            Math.round((s.yes_prob || 0) * 1000) / 10 + "%";
        }).join("<br>") + "</div>";
    }
    if (v.setup && v.setup.verdict) {
      var scol = v.setup.verdict.indexOf("LONG") >= 0 ? "#16a34a"
        : v.setup.verdict.indexOf("SHORT") >= 0 ? "#dc2626" : "#d97706";
      h += '<div class="ict-sec"><h4>Setup-Scanner</h4>' +
        '<div class="ict-lv"><i style="background:' + scol + '"></i>' +
        '<b style="color:' + scol + '">' + esc(v.setup.verdict) +
        "</b> <span class='tf'>Score " + esc(String(v.setup.score)) +
        "</span></div><ul>" +
        (v.setup.reasons || []).map(function (x) {
          return "<li>" + esc(x) + "</li>";
        }).join("") + "</ul></div>";
    }
    if (v.ai && v.ai.length) {
      h += '<div class="ict-box ict-box-ai"><b>KI-Einschätzung</b> (Hypothese)<br>' +
        v.ai.map(function (a) { return esc(String(a).replace(/^\u2022\s*/, "\u2022 ")); }).join("<br>") +
        "</div>";
    }
    if (v.vibe && v.vibe.length) {
      h += '<div class="ict-box ict-box-vibe"><b>Vibe-Hypothesen</b> (keine Beweise)<br>' +
        v.vibe.map(function (a) { return esc(a); }).join("<br>") + "</div>";
    }
    var unc = v.uncertain
      ? '<b style="color:#ffb020">hoch \u2013 Signale widersprechen sich</b>'
      : '<b style="color:#2ecc71">normal</b>';
    h += '<div class="ict-sec" style="padding-top:0"><h4>Status</h4>' +
      'Datenstand ' + esc(String(v.data_age).replace("T", " ")) +
      ' UTC \u00b7 Unsicherheit: ' + unc + "</div>";
    h += "</div>";
    return h;
  }

  function orderCard(v) {
    var okCls = v.ok ? "ict-order-ok" : "ict-order-err";
    var rows = [];
    if (v.symbol) rows.push(["Symbol", esc(v.symbol)]);
    if (v.side) rows.push(["Richtung", esc(v.side)]);
    if (v.qty) rows.push(["Menge", esc(v.qty)]);
    if (v.margin !== undefined) rows.push(["Margin", esc(v.margin) + " USDT"]);
    if (v.leverage !== undefined) rows.push(["Hebel", "x" + esc(v.leverage)]);
    if (v.notional !== undefined) rows.push(["Positionswert", "~" + esc(v.notional) + " USDT"]);
    if (v.order_id) rows.push(["Order-ID", esc(v.order_id)]);
    return '<div class="ict-card ' + okCls + '">' +
      '<div class="ict-card-head"><span>' + (v.ok ? "\u2705 " : "\u274c ") +
      esc(v.action || "") + '</span><span class="pill">DEMO</span></div>' +
      '<div class="ict-kv">' + rows.map(function (r) {
        return '<span class="k">' + r[0] + '</span><span class="v">' + r[1] + "</span>";
      }).join("") + "</div></div>";
  }

  function positionsCard(v) {
    var rows = v.rows || [];
    if (!rows.length) {
      return '<div class="ict-card ict-dec-OTHER"><div class="ict-card-head">' +
        '<span>Positionen</span><span class="pill">0</span></div>' +
        '<div class="ict-sec">Aktuell sind keine Positionen offen.</div></div>';
    }
    var h = '<div class="ict-card ict-dec-OTHER">' +
      '<div class="ict-card-head"><span>Offene Positionen</span>' +
      '<span class="pill">' + rows.length + '</span></div>' +
      '<table class="ict-table"><tr><th>Symbol</th><th>B\u00f6rse</th>' +
      '<th>Seite</th><th>Menge</th><th>Entry</th><th>PnL</th><th>TP / SL</th></tr>';
    var total = 0;
    rows.forEach(function (r) {
      var pnl = Number(r.pnl);
      if (isFinite(pnl)) total += pnl;
      var vb = r.venue === "bitunix"
        ? '<span class="ict-neg">LIVE</span>'
        : '<span style="color:#9fc4e8">Demo</span>';
      h += "<tr><td><b>" + esc(r.symbol) + "</b></td><td>" + vb + "</td><td>" +
        esc(r.side) + "</td><td>" + esc(r.size) + "</td><td>" + esc(r.entry) +
        '</td><td class="' + (pnl >= 0 ? "ict-pos" : "ict-neg") + '">' +
        esc(r.pnl) + "</td><td>" + esc(r.tp) + " / " + esc(r.sl) + "</td></tr>";
    });
    h += '<tr><td colspan="5" style="text-align:right;border:0">' +
      '<b>Gesamt-PnL</b></td><td colspan="2" class="' +
      (total >= 0 ? "ict-pos" : "ict-neg") + '" style="border:0"><b>' +
      total.toFixed(2) + ' USDT</b></td></tr>';
    h += "</table></div>";
    return h;
  }

  function addCard(data, meta) {
    var d = document.createElement("div");
    d.className = "ict-ag-msg ict-ag-bot";
    var v = data.view;
    var body = "";
    if (v && v.kind === "analysis") body = analysisCard(v);
    else if (v && v.kind === "order") body = orderCard(v);
    else if (v && v.kind === "positions") body = positionsCard(v);
    else body = '<div style="white-space:pre-wrap">' + esc(data.answer || "") + "</div>";
    var foot = "";
    if (meta && meta.intent) foot += '<div class="ict-ag-src">Typ: ' + esc(meta.intent) + "</div>";
    if (meta && meta.sources && meta.sources.length) {
      var src = meta.sources.map(function (s) {
        return String(s).replace(/T\d\d:\d\d:\d\d[^\s]*/g,
          function (m) { return " " + m.slice(1, 6) + " UTC"; });
      });
      foot += '<div class="ict-ag-src">Quellen: ' + esc(src.join(" \u00b7 ")) + "</div>";
    }
    d.innerHTML = body + foot;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    // Liquidationen erscheinen jetzt als Heatmap direkt im Chart
    // (Gruppen-Toggle "Liquidationen") — kein schwebender Kasten mehr.
    var oldStrip = document.getElementById("ict-liq-strip");
    if (oldStrip) oldStrip.remove();
    return d;
  }

  async function ask() {
    var q = input.value.trim();
    if (!q) return;
    input.value = "";
    add("user", q);
    send.disabled = true;
    var pending = add("bot", "\u2026analysiere Marktdaten und Signale\u2026");
    try {
      var ctx = context();
      var res = await fetch("/api/agent/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          surface: surface(),
          instrument: ctx.instrument,
          timeframe: ctx.timeframe
        })
      });
      var data = await res.json();
      pending.remove();
      addCard(data, {
        intent: data.intent && data.intent.intent,
        sources: data.sources
      });
    } catch (e) {
      pending.remove();
      add("bot", "Fehler: " + e.message);
    } finally {
      send.disabled = false;
      input.focus();
    }
  }

  bubble.addEventListener("click", function () {
    panel.classList.toggle("open");
    if (panel.classList.contains("open")) input.focus();
  });
  panel.querySelector(".ict-ag-close").addEventListener("click", function () {
    panel.classList.remove("open");
  });
  send.addEventListener("click", ask);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      ask();
    }
  });

  add("bot", "Bereit \u2014 Analysen mit farbcodierter Entscheidung, KI-Hypothese und Live-Daten. Ausdrückliche Trade-Aufträge laufen über die Risk-Engine auf Bybit Demo.");
})();

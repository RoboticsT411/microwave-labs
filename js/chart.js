/* Small SVG line chart with a hover crosshair and readout.
   The same drawing code makes the PNG used in the Word and PDF downloads. */
(function () {
  const COLORS = ["#257de0", "#f47230", "#00b894"];
  const INK = "#1b1f24", MUTED = "#5b6470", GRID = "#d9dee5", AXIS = "#9aa3ad";

  function niceTicks(min, max, n) {
    const span = max - min || 1;
    const step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= n) || 10 * mag;
    const out = [];
    for (let v = Math.ceil(min / step - 1e-9) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = v => {
    const a = Math.abs(v);
    if (a === 0) return "0";
    if (a >= 100) return v.toFixed(0);
    if (a >= 10) return v.toFixed(1);
    if (a >= 1) return v.toFixed(2);
    return Number(v.toPrecision(3)).toString();
  };

  function domain(cfg) {
    let xs = [], ys = [];
    cfg.series.forEach(s => s.points.forEach(p => { xs.push(p[0]); ys.push(p[1]); }));
    const x = cfg.x || [Math.min(...xs), Math.max(...xs)];
    let y = cfg.y;
    if (!y) {
      if (!ys.length) y = [0, 1];
      else {
        let lo = Math.min(...ys), hi = Math.max(...ys);
        if (cfg.yZero && lo > 0) lo = 0;
        if (cfg.yZero && hi < 0) hi = 0;
        const pad = (hi - lo || Math.abs(hi) || 1) * 0.12;
        y = [lo - (cfg.yZero && lo === 0 ? 0 : pad), hi + (cfg.yZero && hi === 0 ? 0 : pad)];
      }
    }
    return { x, y };
  }

  // Returns {svg, scale} for a chart of size W x H.
  function build(cfg, W, H) {
    const m = { l: 62, r: cfg.labelRight ? 120 : 18, t: cfg.svgLegend && cfg.series.length > 1 ? 40 : 14, b: 46 };
    const d = domain(cfg);
    const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const sx = v => m.l + (v - d.x[0]) / (d.x[1] - d.x[0]) * pw;
    const sy = v => m.t + ph - (v - d.y[0]) / (d.y[1] - d.y[0]) * ph;
    const xt = cfg.xTicks || niceTicks(d.x[0], d.x[1], Math.max(3, Math.floor(pw / 80)));
    const yt = niceTicks(d.y[0], d.y[1], Math.max(3, Math.floor(ph / 45)));
    const dec = t => t.length > 1 ? Math.max(0, ...t.map(v => (String(+v.toFixed(6)).split(".")[1] || "").length)) : 2;
    const xd = dec(xt), yd = dec(yt);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif" font-size="12">`;
    s += `<rect width="${W}" height="${H}" fill="#ffffff"/>`;
    if (cfg.minor) {
      const minor = (t, n) => { const st = (t[1] - t[0]) / n, out = []; for (let v = t[0] - (t[1] - t[0]); v <= t[t.length - 1] + (t[1] - t[0]); v += st) out.push(v); return out; };
      if (xt.length > 1) minor(xt, 5).forEach(v => { if (v > d.x[0] && v < d.x[1]) s += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${m.t}" y2="${m.t + ph}" stroke="#edf0f4"/>`; });
      if (yt.length > 1) minor(yt, 5).forEach(v => { if (v > d.y[0] && v < d.y[1]) s += `<line x1="${m.l}" x2="${m.l + pw}" y1="${sy(v)}" y2="${sy(v)}" stroke="#edf0f4"/>`; });
    }
    yt.forEach(v => { s += `<line x1="${m.l}" x2="${m.l + pw}" y1="${sy(v)}" y2="${sy(v)}" stroke="${GRID}"/>`
      + `<text x="${m.l - 8}" y="${sy(v) + 4}" text-anchor="end" fill="${MUTED}">${v.toFixed(yd)}</text>`; });
    xt.forEach(v => { s += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${m.t}" y2="${m.t + ph}" stroke="${GRID}"/>`
      + `<text x="${sx(v)}" y="${m.t + ph + 18}" text-anchor="middle" fill="${MUTED}">${v.toFixed(xd)}</text>`; });
    s += `<line x1="${m.l}" x2="${m.l + pw}" y1="${m.t + ph}" y2="${m.t + ph}" stroke="${AXIS}"/>`;
    s += `<line x1="${m.l}" x2="${m.l}" y1="${m.t}" y2="${m.t + ph}" stroke="${AXIS}"/>`;
    s += `<text x="${m.l + pw / 2}" y="${H - 8}" text-anchor="middle" fill="${INK}">${esc(cfg.xLabel)}</text>`;
    s += `<text transform="translate(16 ${m.t + ph / 2}) rotate(-90)" text-anchor="middle" fill="${INK}">${esc(cfg.yLabel)}</text>`;
    (cfg.vlines || []).slice().sort((a, b) => a.x - b.x).forEach((v, i) => {
      if (v.x < d.x[0] || v.x > d.x[1]) return;
      const right = sx(v.x) > m.l + pw - 70;
      s += `<line x1="${sx(v.x)}" x2="${sx(v.x)}" y1="${m.t}" y2="${m.t + ph}" stroke="${COLORS[1]}" stroke-width="1.5" stroke-dasharray="5 4"/>`
        + `<text x="${sx(v.x) + (right ? -4 : 4)}" y="${m.t + 12 + (i % 5) * 14}" text-anchor="${right ? "end" : "start"}" fill="${INK}" font-size="11">${esc(v.label)}</text>`;
    });
    if (cfg.zeroLine && d.y[0] < 0 && d.y[1] > 0) s += `<line x1="${m.l}" x2="${m.l + pw}" y1="${sy(0)}" y2="${sy(0)}" stroke="${AXIS}"/>`;
    if (cfg.svgLegend && cfg.series.length > 1) {
      let lx = m.l;
      cfg.series.forEach((se, i) => {
        const col = se.color || COLORS[i % COLORS.length];
        s += `<circle cx="${lx + 5}" cy="16" r="5" fill="${col}"/><text x="${lx + 15}" y="20" fill="${INK}" font-size="13">${esc(se.name)}</text>`;
        lx += 30 + se.name.length * 7.5;
      });
    }
    s += `<g clip-path="none">`;
    cfg.series.forEach((se, i) => {
      const col = se.color || COLORS[i % COLORS.length];
      const pts = se.points.filter(p => p[0] >= d.x[0] && p[0] <= d.x[1]);
      if (se.line !== false && pts.length > 1)
        s += `<polyline fill="none" stroke="${col}" stroke-width="2" stroke-linejoin="round" points="${pts.map(p => `${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ")}"/>`;
      if (se.markers) pts.forEach(p => { s += `<circle cx="${sx(p[0])}" cy="${sy(p[1])}" r="4.5" fill="${col}" stroke="#fff" stroke-width="2"/>`; });
      if (cfg.labelRight && pts.length) {
        const last = pts[pts.length - 1];
        s += `<text x="${sx(last[0]) + 10}" y="${sy(last[1]) + 4 + (se.labelDy || 0)}" fill="${INK}">${esc(se.name)}</text>`;
      }
    });
    s += `</g></svg>`;
    return { svg: s, sx, sy, d, m, pw, ph };
  }

  function interp(points, x) {
    if (!points.length) return null;
    if (x < points[0][0] || x > points[points.length - 1][0]) return null;
    for (let i = 1; i < points.length; i++) {
      const [x0, y0] = points[i - 1], [x1, y1] = points[i];
      if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0 || 1);
    }
    return points[points.length - 1][1];
  }

  // Interactive chart in a host element. Returns {update(cfg)}.
  function mount(host, cfg) {
    host.classList.add("chart");
    const box = document.createElement("div"); box.className = "chart-box";
    const tip = document.createElement("div"); tip.className = "chart-tip"; tip.hidden = true;
    const legend = document.createElement("div"); legend.className = "chart-legend";
    host.append(legend, box, tip);
    let cur = cfg, geo = null, hoverLayer = null;

    function draw() {
      const W = Math.max(300, box.clientWidth || host.clientWidth || 600);
      const H = cur.height || Math.round(Math.min(380, Math.max(240, W * 0.5)));
      geo = build(cur, W, H);
      box.innerHTML = geo.svg;
      const svg = box.firstChild;
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", cur.title || cur.yLabel);
      hoverLayer = document.createElementNS("http://www.w3.org/2000/svg", "g");
      svg.append(hoverLayer);
      legend.innerHTML = cur.series.length > 1 || cur.legend
        ? cur.series.map((s, i) => `<span><i style="background:${s.color || COLORS[i]}"></i>${esc(s.name)}</span>`).join("")
        : "";
    }
    function hover(ev) {
      if (!geo) return;
      const r = box.firstChild.getBoundingClientRect();
      const px = ev.clientX - r.left, py = ev.clientY - r.top;
      const { m, pw, ph, d, sx, sy } = geo;
      if (px < m.l || px > m.l + pw || py < m.t - 4 || py > m.t + ph + 4) { leave(); return; }
      let x = d.x[0] + (px - m.l) / pw * (d.x[1] - d.x[0]);
      const rows = [];
      let snapped = false;
      // Discrete series (results): snap to nearest point in x.
      const discrete = cur.series.filter(s => s.markers && s.line !== true && !s.continuous);
      if (cur.snap) {
        const xsAll = [...new Set(cur.series.flatMap(s => s.points.map(p => p[0])))];
        if (xsAll.length) { x = xsAll.reduce((a, b) => Math.abs(b - x) < Math.abs(a - x) ? b : a); snapped = true; }
      }
      let g = `<line x1="${sx(x)}" x2="${sx(x)}" y1="${m.t}" y2="${m.t + ph}" stroke="#5b6470" stroke-dasharray="3 3"/>`;
      cur.series.forEach((s, i) => {
        const col = s.color || COLORS[i % COLORS.length];
        let y = null;
        if (snapped || (s.markers && !s.continuous)) {
          const p = s.points.find(p => Math.abs(p[0] - x) < 1e-9); y = p ? p[1] : null;
        } else y = interp(s.points, x);
        if (y == null || y < d.y[0] || y > d.y[1]) return;
        g += `<circle cx="${sx(x)}" cy="${sy(y)}" r="5" fill="${col}" stroke="#fff" stroke-width="2"/>`;
        rows.push(`<div><i style="background:${col}"></i>${esc(s.name)}: <b>${esc(cur.fmtY ? cur.fmtY(y) : fmt(y))}</b></div>`);
      });
      hoverLayer.innerHTML = g;
      if (!rows.length && !cur.showX) { tip.hidden = true; return; }
      tip.innerHTML = `<div class="tx">${esc(cur.xName || cur.xLabel)}: <b>${esc(cur.fmtX ? cur.fmtX(x) : fmt(x))}</b></div>` + rows.join("");
      tip.hidden = false;
      const hr = host.getBoundingClientRect();
      let left = ev.clientX - hr.left + 14, top = ev.clientY - hr.top + 14;
      if (left + tip.offsetWidth > hr.width) left = ev.clientX - hr.left - tip.offsetWidth - 14;
      tip.style.left = left + "px"; tip.style.top = top + "px";
    }
    function leave() { tip.hidden = true; if (hoverLayer) hoverLayer.innerHTML = ""; }
    box.addEventListener("pointermove", hover);
    box.addEventListener("pointerdown", hover);
    box.addEventListener("pointerleave", leave);
    const ro = new ResizeObserver(() => draw());
    ro.observe(box);
    draw();
    return { update(c) { cur = c; draw(); } };
  }

  // PNG bytes for downloads.
  function toPng(cfg, W = 900, H = 420) {
    const { svg } = build(Object.assign({}, cfg, { svgLegend: true }), W, H);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = W * 2; c.height = H * 2;
        const ctx = c.getContext("2d"); ctx.scale(2, 2); ctx.drawImage(img, 0, 0);
        c.toBlob(b => b ? b.arrayBuffer().then(buf => resolve({ data: buf, width: W, height: H })) : reject(new Error("chart image failed")), "image/png");
      };
      img.onerror = () => reject(new Error("chart image failed"));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }

  window.Chart = { mount, toPng, interp, COLORS };
})();

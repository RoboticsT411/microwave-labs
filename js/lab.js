/* Results companion: measurement entry, automatic calculations, interactive graphs, photos. */
(function () {
  const LAB = window.LAB, CAL = window.CAL;
  const state = Store.loadState(LAB.id);
  state.fields = state.fields || {};
  state.tables = state.tables || {};
  let saveTimer = null;
  const listeners = [];
  const changed = () => listeners.forEach(fn => fn());

  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { try { Store.saveState(LAB.id, state); } catch (e) { /* storage unavailable */ } }, 250);
  }
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") e.className = v;
      else if (k === "text") e.textContent = v;
      else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    kids.flat().forEach(k => k != null && e.append(k));
    return e;
  }
  function toast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg; t.classList.add("show");
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200);
  }
  window.toast = toast;

  /* ---------- Calculations ---------- */
  const fkey = f => f.toFixed(2);
  const fLabel = f => (f === 3 ? "3.0" : String(f));
  const tuningFor = f => { const r = CAL.table1.find(r => Math.abs(r[0] - f) < 1e-6); return r ? r[1].toFixed(2) : ""; };
  const num = s => {
    if (s == null || String(s).trim() === "") return null;
    const v = Number(String(s).trim().replace(",", ".").replace(/[−–]/g, "-"));
    return Number.isFinite(v) ? v : NaN;
  };
  const sig = (v, n = 3) => (v == null || !Number.isFinite(v)) ? "" : (v === 0 ? "0" : String(Number(v.toPrecision(n))));
  const fix2 = v => (v == null || !Number.isFinite(v)) ? "" : v.toFixed(2);

  // Detector voltage (mV, either sign) -> power in mW, using the most detailed calibration graph that covers it.
  function powerFromMv(mv) {
    if (mv == null || Number.isNaN(mv)) return { mw: null, fig: "", note: "" };
    const a = Math.abs(mv);
    const pick = (name, pts, scale) => {
      const y = Chart.interp(pts, a);
      return { mw: y == null ? null : y * scale, fig: "Figure " + name, note: "" };
    };
    if (a === 0) return { mw: null, fig: "", note: "No signal (0 mV)" };
    if (a < CAL.E[0][0]) return { mw: null, fig: "", note: a < 1
      ? `Below 0.4 mV, the lowest point on the graphs. If your meter shows ${a} V, type ${+(a * 1000).toFixed(3)}`
      : "Below 0.4 mV, the lowest point on the graphs" };
    if (a <= 10) return pick("E", CAL.E, 1e-3);
    if (a <= 100) return pick("F", CAL.F, 1e-3);
    if (a <= 500) return pick("C", CAL.C, 1);
    if (a <= CAL.D[CAL.D.length - 1][0]) return pick("D", CAL.D, 1);
    return { mw: null, fig: "", note: `Above the graphs (highest is ${CAL.D[CAL.D.length - 1][0]} mV)` };
  }
  window.powerFromMv = powerFromMv;

  function rowData(expId, f) {
    state.tables[expId] = state.tables[expId] || {};
    const k = fkey(f);
    if (!state.tables[expId][k]) state.tables[expId][k] = { vt: tuningFor(f) };
    return state.tables[expId][k];
  }

  function compute(exp) {
    const ref = exp.ratio ? compute(LAB.experiments[0]) : null;
    return LAB.frequencies.map((f, i) => {
      const r = rowData(exp.id, f);
      const vd = num(r.vd);
      const conv = powerFromMv(vd);
      const p = conv.mw;
      const p2 = ref ? ref[i].p : null;
      const ratio = exp.ratio && p != null && p2 != null && p2 > 0 ? p / p2 : null;
      const db = ratio != null && ratio > 0 ? 10 * Math.log10(ratio) : null;
      const dbm = !exp.ratio && p != null && p > 0 ? 10 * Math.log10(p) : null;
      return { f, step: exp.steps[f] || exp.steps.other, vt: r.vt || "", vd: r.vd || "", vdNum: vd,
        fig: conv.fig, note: conv.note, p, p2, ratio, db, dbm };
    });
  }
  window.computeExp = compute;

  // Table headings and strings, shared by the page and the downloads.
  function tableFor(exp) {
    const rows = compute(exp);
    const head = ["Lab step", "f (GHz)", "VCO tuning voltage (V)", exp.detHead, "Calibration graph used", exp.powHead];
    const plain = ["Lab step", "f (GHz)", "VCO tuning voltage (V)", exp.detHead, "Calibration graph used", exp.powPlain];
    if (!exp.ratio) { head.push("P₂ (dBm)"); plain.push("P2 (dBm)"); }
    else {
      head.push("P₂ from Exp 1 (mW)", `${exp.sym}/P₂`, `10 log₁₀(${exp.sym}/P₂) (dB), step (ii)`);
      plain.push("P2 from Exp 1 (mW)", `${exp.symPlain}/P2`, `10log10(${exp.symPlain}/P2) (dB)`);
    }
    const body = rows.map(r => {
      const base = [r.step, fLabel(r.f), r.vt, r.vd, r.fig || r.note, sig(r.p)];
      return exp.ratio ? base.concat(sig(r.p2), sig(r.ratio), fix2(r.db)) : base.concat(fix2(r.dbm));
    });
    return { head, plain, body, rows };
  }
  window.tableFor = tableFor;

  function summary() {
    const e = LAB.experiments.map(compute);
    return {
      head: ["f (GHz)", "P₂ (mW)", "P₂ (dBm)", "Isolation, 10 log₁₀(P₃/P₂) (dB)", "Reflection, 10 log₁₀(P₃IR/P₂) (dB)", "Non-reciprocity, 10 log₁₀(P₁/P₂) (dB)"],
      plain: ["f (GHz)", "P2 (mW)", "P2 (dBm)", "Isolation (dB)", "Reflection (dB)", "Non-reciprocity (dB)"],
      body: LAB.frequencies.map((f, i) => [fLabel(f), sig(e[0][i].p), fix2(e[0][i].dbm), fix2(e[1][i].db), fix2(e[2][i].db), fix2(e[3][i].db)])
    };
  }
  window.summaryTable = summary;

  /* ---------- Chart configs (also used by the downloads) ---------- */
  function p2Chart() {
    const rows = compute(LAB.experiments[0]).filter(r => r.p != null);
    return { title: "Transmitted power P2 against frequency", xLabel: "Frequency (GHz)", xName: "f", yLabel: "P₂ (mW)",
      x: [2.4, 3.6], xTicks: [2.5, 2.75, 3.0, 3.25, 3.5], yZero: true, snap: true, fmtX: v => v + " GHz", fmtY: v => sig(v) + " mW",
      series: [{ name: "P₂", points: rows.map(r => [r.f, r.p]), markers: true }] };
  }
  function ratioChart() {
    const names = ["Isolation, P₃/P₂", "Reflection, P₃IR/P₂", "Non-reciprocity, P₁/P₂"];
    return { title: "Power ratios against frequency", xLabel: "Frequency (GHz)", xName: "f", yLabel: "Ratio (dB)",
      x: [2.4, 3.6], xTicks: [2.5, 2.75, 3.0, 3.25, 3.5], snap: true, zeroLine: true, legend: true, yZero: true,
      fmtX: v => v + " GHz", fmtY: v => v.toFixed(2) + " dB",
      series: LAB.experiments.slice(1).map((exp, i) => ({ name: names[i], markers: true,
        points: compute(exp).filter(r => r.db != null).map(r => [r.f, r.db]) })) };
  }
  window.resultCharts = () => [p2Chart(), ratioChart()];

  /* ---------- Experiment tables ---------- */
  function renderExperiment(host, exp) {
    const thead = el("thead"), tbody = el("tbody");
    const cols = exp.ratio ? 9 : 7;
    LAB.frequencies.forEach(f => {
      const r = rowData(exp.id, f);
      const tr = el("tr");
      for (let j = 0; j < cols; j++) {
        if (j === 2 || j === 3) {
          const key = j === 2 ? "vt" : "vd";
          const inp = el("input", { inputmode: "decimal", "aria-label": `${j === 2 ? "VCO tuning voltage (V)" : exp.detHead} at ${fLabel(f)} GHz`,
            placeholder: j === 2 ? tuningFor(f) : "type reading" });
          inp.value = r[key] || "";
          inp.addEventListener("input", () => {
            r[key] = inp.value.trim();
            inp.classList.toggle("invalid", Number.isNaN(num(inp.value)));
            save(); changed();
          });
          tr.append(el("td", { class: "in" }, inp));
        } else tr.append(el("td", { class: j < 2 ? "" : "calc" }));
      }
      tbody.append(tr);
    });
    function paint() {
      const t = tableFor(exp);
      thead.innerHTML = "";
      thead.append(el("tr", {}, t.head.map((h, j) => el("th", { scope: "col", class: j === 2 || j === 3 ? "th-in" : "", text: h }))));
      t.body.forEach((cells, i) => {
        const tr = tbody.children[i];
        cells.forEach((v, j) => { if (j !== 2 && j !== 3) tr.children[j].textContent = v; });
        tr.children[4].classList.toggle("warn-cell", !!t.rows[i].note);
      });
    }
    host.append(el("div", { class: "table-wrap" }, el("table", { class: "data" }, thead, tbody)));
    listeners.push(paint);
    paint();
  }
  document.querySelectorAll("[data-exp]").forEach(host => {
    const exp = LAB.experiments.find(e => e.id === host.dataset.exp);
    if (exp) renderExperiment(host, exp);
  });

  /* ---------- Results ---------- */
  const sumHost = document.getElementById("summary-table");
  if (sumHost) {
    const paintSummary = () => {
      const t = summary();
      sumHost.innerHTML = "";
      sumHost.append(el("thead", {}, el("tr", {}, t.head.map(h => el("th", { text: h })))),
        el("tbody", {}, t.body.map(r => el("tr", {}, r.map((v, j) => el("td", { class: j ? "calc" : "", text: v }))))));
    };
    listeners.push(paintSummary); paintSummary();
  }
  const c1 = document.getElementById("chart-p2"), c2 = document.getElementById("chart-ratio");
  if (c1 && c2) {
    const a = Chart.mount(c1, p2Chart()), b = Chart.mount(c2, ratioChart());
    listeners.push(() => { a.update(p2Chart()); b.update(ratioChart()); });
  }

  /* ---------- Calibration graph explorer ---------- */
  const GRAPHS = {
    C: { label: "Figure C (0–500 mV)", pts: CAL.C, x: [0, 500], unit: "mW", scale: 1, y: [0, 4.5] },
    D: { label: "Figure D (0.5–1.0 V)", pts: CAL.D, x: [500, 1000], unit: "mW", scale: 1, y: [4, 16] },
    E: { label: "Figure E (0–10 mV)", pts: CAL.E, x: [0, 10], unit: "µW", scale: 1000, y: [0, 18] },
    F: { label: "Figure F (0–100 mV)", pts: CAL.F, x: [0, 100], unit: "µW", scale: 1000, y: [0, 300] },
    T1: { label: "Table 1 (VCO)", vco: true }
  };
  let current = "C", probe = null;
  const calHost = document.getElementById("cal-chart");
  function calCfg() {
    const g = GRAPHS[current];
    if (g.vco) return { xLabel: "Tuning voltage (V)", xName: "Tuning voltage", yLabel: "Output frequency (GHz)", x: [0, 30], y: [2.4, 3.7],
      fmtX: v => v.toFixed(2) + " V", fmtY: v => v.toFixed(3) + " GHz",
      series: [{ name: "VCO, Table 1", points: CAL.table1.map(([f, v]) => [v, f]), markers: false, continuous: true }] };
    const readings = [];
    LAB.experiments.forEach(exp => compute(exp).forEach(r => {
      if (r.vdNum == null || Number.isNaN(r.vdNum) || r.p == null) return;
      const a = Math.abs(r.vdNum);
      if (a >= g.x[0] && a <= g.x[1] && r.fig === "Figure " + current) readings.push([a, r.p * g.scale]);
    }));
    if (probe != null && probe >= g.x[0] && probe <= g.x[1]) { const y = Chart.interp(g.pts, probe); if (y != null) readings.push([probe, y]); }
    readings.sort((a, b) => a[0] - b[0]);
    const series = [{ name: "Calibration curve", points: g.pts, continuous: true }];
    if (readings.length) series.push({ name: "Your readings", points: readings, markers: true, line: false, color: Chart.COLORS[1] });
    return { xLabel: "Detector output voltage, magnitude (mV)", xName: "Detector voltage", yLabel: `Power input (${g.unit})`, x: g.x, y: g.y,
      fmtX: v => v.toFixed(g.x[1] <= 10 ? 2 : 1) + " mV", fmtY: v => sig(v, 4) + " " + g.unit, series };
  }
  if (calHost) {
    const chart = Chart.mount(calHost, calCfg());
    const tabs = document.getElementById("cal-tabs");
    const keys = Object.keys(GRAPHS);
    const select = k => { current = k; [...tabs.children].forEach((b, i) => b.setAttribute("aria-pressed", String(keys[i] === k))); chart.update(calCfg()); };
    keys.forEach(k => tabs.append(el("button", { type: "button", "aria-pressed": String(k === current), text: GRAPHS[k].label, onclick: () => select(k) })));
    listeners.push(() => chart.update(calCfg()));
    const inp = document.getElementById("conv-in"), out = document.getElementById("conv-out");
    inp.addEventListener("input", () => {
      const v = num(inp.value);
      probe = null;
      if (v == null || Number.isNaN(v)) { out.textContent = "Type a detector voltage in mV."; chart.update(calCfg()); return; }
      const c = powerFromMv(v);
      if (c.mw == null) { out.textContent = c.note + "."; chart.update(calCfg()); return; }
      out.textContent = `${sig(c.mw, 4)} mW = ${sig(c.mw * 1000, 4)} µW = ${(10 * Math.log10(c.mw)).toFixed(2)} dBm (from ${c.fig})`;
      probe = Math.abs(v);
      select(c.fig.slice(-1));
    });
  }

  /* ---------- Reference tables ---------- */
  const t1 = document.getElementById("table1-body");
  if (t1) {
    t1.append(el("thead", {}, el("tr", {}, el("th", { text: "Frequency (GHz)" }), el("th", { text: "Tuning voltage (V)" }))));
    t1.append(el("tbody", {}, CAL.table1.map(([f, v]) => el("tr", { class: LAB.frequencies.some(x => Math.abs(x - f) < 1e-6) ? "hl" : "" },
      el("td", { text: f.toFixed(2) }), el("td", { text: v.toFixed(2) })))));
  }
  const dt = document.getElementById("dbm-table");
  if (dt) {
    dt.append(el("thead", {}, el("tr", {}, el("th", { text: "Power (dBm)" }), el("th", { text: "Power (mW)" }))));
    const rows = [];
    for (let d = -10; d <= 11; d++) rows.push(el("tr", {}, el("td", { text: d < 0 ? "−" + Math.abs(d) : (d > 0 ? "+" + d : "0") }), el("td", { text: Math.pow(10, d / 10).toFixed(4) })));
    dt.append(el("tbody", {}, rows));
  }

  /* ---------- Free-text fields ---------- */
  document.querySelectorAll("[data-field]").forEach(inp => {
    inp.value = state.fields[inp.dataset.field] || "";
    inp.addEventListener("input", () => { state.fields[inp.dataset.field] = inp.value; save(); });
  });
  window.getFields = () => Object.assign({}, state.fields);

  /* ---------- Photos ---------- */
  function resizeImage(file, maxSide = 1600) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.round(img.naturalWidth * s), h = Math.round(img.naturalHeight * s);
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        c.toBlob(b => b ? b.arrayBuffer().then(buf => resolve({ data: buf, width: w, height: h })) : reject(new Error("could not read image")), "image/jpeg", 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("not an image")); };
      img.src = url;
    });
  }
  function renderPhotos(host) {
    const section = host.dataset.photos;
    const grid = el("div", { class: "photos" });
    const input = el("input", { type: "file", accept: "image/*", multiple: "" });
    input.addEventListener("change", async () => {
      for (const file of input.files) {
        try {
          const r = await resizeImage(file);
          await Store.putPhoto({ id: `${LAB.id}-${section}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            lab: LAB.id, section, caption: "", type: "jpg", added: Date.now(), ...r });
        } catch (e) { toast(`Could not add ${file.name}: ${e.message}`); }
      }
      input.value = ""; draw();
    });
    host.append(grid, el("div", { class: "btn-row" },
      el("label", { class: "btn secondary small file-btn" }, "Add photo", input),
      el("span", { class: "hint", text: "Optional. Photos go into your download under this heading." })));
    async function draw() {
      grid.innerHTML = "";
      let list = [];
      try { list = (await Store.photos(LAB.id)).filter(p => p.section === section); } catch (e) { return; }
      list.forEach(p => {
        const url = URL.createObjectURL(new Blob([p.data], { type: "image/jpeg" }));
        const cap = el("input", { placeholder: "Caption (optional)", "aria-label": "Photo caption" });
        cap.value = p.caption || "";
        cap.addEventListener("change", () => { p.caption = cap.value; Store.putPhoto(p); });
        grid.append(el("div", { class: "photo" }, el("img", { src: url, alt: p.caption || "Uploaded photo" }), cap,
          el("button", { class: "btn danger small", type: "button", text: "Remove", onclick: async () => { await Store.deletePhoto(p.id); draw(); } })));
      });
    }
    draw();
  }
  document.querySelectorAll("[data-photos]").forEach(renderPhotos);

  /* ---------- Clear ---------- */
  const clear = document.getElementById("clear-all");
  if (clear) clear.addEventListener("click", async () => {
    if (!clear.dataset.armed) {
      clear.dataset.armed = "1"; clear.textContent = "Click again to delete everything";
      setTimeout(() => { delete clear.dataset.armed; clear.textContent = "Clear all my data"; }, 4000);
      return;
    }
    try { Store.clearState(LAB.id); await Store.clearPhotos(LAB.id); } catch (e) { /* ignore */ }
    location.reload();
  });
})();

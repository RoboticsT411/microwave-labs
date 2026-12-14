/* Results companion: students type their readings AND their own calculated values;
   the page checks each calculated value and shows the calibration graph beside each table. */
(function () {
  const LAB = window.LAB, CAL = window.CAL;
  let state = {};
  try { state = Store.loadState(LAB.id); } catch (e) { state = {}; }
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
      else if (k === "html") e.innerHTML = v;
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

  /* ---------- Numbers ---------- */
  const fkey = f => f.toFixed(2);
  const fLabel = f => (f === 3 ? "3.0" : String(f));
  const tuningFor = f => { const r = CAL.table1.find(r => Math.abs(r[0] - f) < 1e-6); return r ? r[1].toFixed(2) : ""; };
  const num = s => {
    if (s == null || String(s).trim() === "") return null;
    const v = Number(String(s).trim().replace(",", ".").replace(/[−–]/g, "-"));
    return Number.isFinite(v) ? v : NaN;
  };
  const ok = v => v != null && Number.isFinite(v);
  const sig = (v, n = 3) => !ok(v) ? "" : (v === 0 ? "0" : String(Number(v.toPrecision(n))));
  const fix2 = v => !ok(v) ? "" : v.toFixed(2);

  // Which graph a detector voltage belongs on, and the power the digitised curve gives (mW).
  function graphFor(mv) {
    if (!ok(mv)) return { fig: "", note: "" };
    const a = Math.abs(mv);
    if (a === 0) return { fig: "", note: "No signal (0 mV)" };
    if (a < CAL.E[0][0]) return { fig: "", note: a < 1
      ? `Below 0.4 mV, the lowest point on the graphs. If your meter shows ${a} V, type ${+(a * 1000).toFixed(3)}`
      : "Below 0.4 mV, the lowest point on the graphs" };
    if (a <= 10) return { fig: "E", mw: Chart.interp(CAL.E, a) / 1000 };
    if (a <= 100) return { fig: "F", mw: Chart.interp(CAL.F, a) / 1000 };
    if (a <= 500) return { fig: "C", mw: Chart.interp(CAL.C, a) };
    if (a <= CAL.D[CAL.D.length - 1][0]) return { fig: "D", mw: Chart.interp(CAL.D, a) };
    return { fig: "", note: `Above the graphs (highest is ${CAL.D[CAL.D.length - 1][0]} mV)` };
  }

  /* Checks. "good" within tolerance, "off" outside, null when there is nothing to check yet.
     Power read from a graph: within 10% (graph-reading accuracy).
     Values calculated from the student's own powers: within 1% or 0.05 dB. */
  function check(typed, expect, kind) {
    if (!ok(typed) || !ok(expect)) return null;
    if (kind === "db") return Math.abs(typed - expect) <= 0.05 ? "good" : "off";
    const tol = kind === "graph" ? 0.10 : 0.01;
    return Math.abs(typed - expect) <= tol * Math.abs(expect) + 1e-12 ? "good" : "off";
  }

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
      const vd = num(r.vd), p = num(r.p);
      const g = graphFor(vd);
      const out = { f, step: exp.steps[f] || exp.steps.other, r, vd, g, p,
        pExp: g.mw, pCheck: check(p, g.mw, "graph") };
      if (!exp.ratio) {
        out.dbm = num(r.dbm);
        out.dbmExp = ok(p) && p > 0 ? 10 * Math.log10(p) : null;
        out.dbmCheck = check(out.dbm, out.dbmExp, "db");
      } else {
        out.p2 = ref[i].p;
        out.ratio = num(r.ratio);
        out.ratioExp = ok(p) && ok(out.p2) && out.p2 > 0 ? p / out.p2 : null;
        out.ratioCheck = check(out.ratio, out.ratioExp, "rel");
        out.db = num(r.db);
        out.dbExp = ok(out.ratioExp) && out.ratioExp > 0 ? 10 * Math.log10(out.ratioExp) : null;
        out.dbCheck = check(out.db, out.dbExp, "db");
      }
      return out;
    });
  }
  window.computeExp = compute;

  /* ---------- Column layout per experiment ---------- */
  function columns(exp) {
    const cols = [
      { h: "Lab step", plain: "Lab step", show: r => r.step },
      { h: "f (GHz)", plain: "f (GHz)", show: r => fLabel(r.f) },
      { h: "VCO tuning voltage (V)", plain: "VCO tuning voltage (V)", input: "vt", ph: r => tuningFor(r.f) },
      { h: exp.detHead, plain: exp.detHead, input: "vd", ph: () => "reading" },
      { h: "Graph to use", plain: "Graph used", show: r => r.g.fig ? "Figure " + r.g.fig : r.g.note, guide: true },
      { h: exp.powHead, plain: exp.powPlain, input: "p", ph: () => "read graph", check: "pCheck", exp: "pExp", expFmt: v => "≈ " + sig(v) }
    ];
    if (!exp.ratio) cols.push({ h: "P₂ (dBm)", plain: "P2 (dBm)", input: "dbm", ph: () => "calculate", check: "dbmCheck", exp: "dbmExp", expFmt: fix2 });
    else cols.push(
      { h: "P₂ from Exp 1 (mW)", plain: "P2 from Exp 1 (mW)", show: r => sig(r.p2), carried: true },
      { h: `${exp.sym}/P₂`, plain: `${exp.symPlain}/P2`, input: "ratio", ph: () => "calculate", check: "ratioCheck", exp: "ratioExp", expFmt: v => sig(v) },
      { h: `10 log₁₀(${exp.sym}/P₂) (dB)`, plain: `10log10(${exp.symPlain}/P2) (dB)`, input: "db", ph: () => "calculate", check: "dbCheck", exp: "dbExp", expFmt: fix2 });
    return cols;
  }

  // Table of the student's own values, for the downloads.
  function tableFor(exp) {
    const cols = columns(exp), rows = compute(exp);
    return {
      head: cols.map(c => c.h), plain: cols.map(c => c.plain),
      body: rows.map(r => cols.map(c => c.input ? (r.r[c.input] || "") : c.show(r)))
    };
  }
  window.tableFor = tableFor;

  function summary() {
    const e = LAB.experiments.map(compute);
    const v = x => ok(x) ? String(x) : "";
    return {
      head: ["f (GHz)", "P₂ (mW)", "P₂ (dBm)", "Isolation, 10 log₁₀(P₃/P₂) (dB)", "Reflection, 10 log₁₀(P₃IR/P₂) (dB)", "Non-reciprocity, 10 log₁₀(P₁/P₂) (dB)"],
      plain: ["f (GHz)", "P2 (mW)", "P2 (dBm)", "Isolation (dB)", "Reflection (dB)", "Non-reciprocity (dB)"],
      body: LAB.frequencies.map((f, i) => [fLabel(f), v(e[0][i].p), v(e[0][i].dbm), v(e[1][i].db), v(e[2][i].db), v(e[3][i].db)])
    };
  }
  window.summaryTable = summary;

  /* ---------- Results chart configs (also used by the downloads) ---------- */
  function p2Chart() {
    const rows = compute(LAB.experiments[0]).filter(r => ok(r.p));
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
        points: compute(exp).filter(r => ok(r.db)).map(r => [r.f, r.db]) })) };
  }
  window.resultCharts = () => [p2Chart(), ratioChart()];

  /* ---------- Calibration graph beside each table ---------- */
  const GRAPHS = {
    C: { label: "Figure C (0–500 mV)", pts: CAL.C, x: [0, 500], unit: "mW", y: [0, 4.5] },
    D: { label: "Figure D (0.5–1.0 V)", pts: CAL.D, x: [500, 1000], unit: "mW", y: [4, 16] },
    E: { label: "Figure E (0–10 mV)", pts: CAL.E, x: [0, 10], unit: "µW", y: [0, 18] },
    F: { label: "Figure F (0–100 mV)", pts: CAL.F, x: [0, 100], unit: "µW", y: [0, 300] },
    T1: { label: "Table 1 (VCO)", vco: true }
  };
  function mountGraph(host, exp) {
    const keys = Object.keys(GRAPHS);
    let current = exp.id === "exp1" || exp.id === "exp3" ? "C" : "F", userPicked = false;
    const tabs = el("div", { class: "seg", role: "group", "aria-label": "Choose a graph" });
    const box = el("div");
    host.append(el("h3", { text: "Calibration graph" }),
      el("p", { class: "hint", text: "Move the mouse over the curve to read the power at your detector voltage. Dashed lines mark the voltages you typed in the table." }),
      tabs, el("div", { class: "chart-card" }, box));
    function cfg() {
      const g = GRAPHS[current];
      if (g.vco) return { xLabel: "Tuning voltage (V)", xName: "Tuning voltage", yLabel: "Output frequency (GHz)", x: [0, 30], y: [2.4, 3.7],
        fmtX: v => v.toFixed(2) + " V", fmtY: v => v.toFixed(3) + " GHz", minor: true, height: 420,
        series: [{ name: "VCO, Table 1", points: CAL.table1.map(([f, v]) => [v, f]), continuous: true }] };
      const marks = compute(exp).filter(r => r.g.fig === current).map(r => ({ x: Math.abs(r.vd), label: fLabel(r.f) + " GHz" }));
      return { xLabel: "Detector output voltage, magnitude (mV)", xName: "Detector voltage", yLabel: `Power input (${g.unit})`, x: g.x, y: g.y,
        fmtX: v => v.toFixed(g.x[1] <= 10 ? 2 : 1) + " mV", fmtY: v => sig(v, 3) + " " + g.unit, vlines: marks, minor: true, height: 420,
        series: [{ name: "Calibration curve", points: g.pts, continuous: true }] };
    }
    const chart = Chart.mount(box, cfg());
    const paintTabs = () => [...tabs.children].forEach((b, i) => b.setAttribute("aria-pressed", String(keys[i] === current)));
    keys.forEach(k => tabs.append(el("button", { type: "button", text: GRAPHS[k].label,
      onclick: () => { current = k; userPicked = true; paintTabs(); chart.update(cfg()); } })));
    paintTabs();
    return {
      // Follow the graph for the reading the student just typed.
      follow(mv) {
        const g = graphFor(num(mv));
        if (g.fig && g.fig !== current) { current = g.fig; paintTabs(); }
        chart.update(cfg());
      },
      refresh() { chart.update(cfg()); }
    };
  }

  /* ---------- Formula calculators: type values in, see the result, copy it into the table ---------- */
  function calculator(title, inputs, outLabel, fn, fmt) {
    const ins = inputs.map(i => el("input", { inputmode: "decimal", placeholder: i.ph || "", "aria-label": i.aria }));
    const out = el("output", { class: "calc-out", text: "–" });
    const run = () => {
      const vals = ins.map(i => num(i.value));
      if (vals.some(v => !ok(v))) { out.textContent = "–"; return; }
      const r = fn(...vals);
      out.textContent = ok(r) ? fmt(r) : "not defined for these values";
    };
    ins.forEach(i => i.addEventListener("input", run));
    const parts = [];
    inputs.forEach((i, k) => parts.push(el("span", { class: "calc-lbl", html: i.label }), ins[k], i.unit ? el("span", { class: "calc-unit", text: i.unit }) : null));
    return el("div", { class: "calc" }, el("span", { class: "calc-title", html: title }), ...parts,
      el("span", { class: "calc-eq", html: outLabel }), out);
  }
  function calculators(exp) {
    const db = v => v.toFixed(2) + " dB";
    if (!exp.ratio) return [calculator("Calculator:", [{ label: "P₂ =", unit: "mW", ph: "e.g. 3.2", aria: "P2 in mW" }],
      "→ P₂ (dBm) = 10 log₁₀(P₂ / 1 mW) =", p => p > 0 ? 10 * Math.log10(p) : NaN, v => v.toFixed(2) + " dBm")];
    const s = exp.sym;
    return [
      calculator("Calculator:", [{ label: `${s} =`, unit: "mW", ph: "e.g. 0.01", aria: `${exp.symPlain} in mW` }, { label: "P₂ =", unit: "mW", ph: "e.g. 3.2", aria: "P2 in mW" }],
        `→ ${s}/P₂ =`, (a, b) => b > 0 ? a / b : NaN, v => sig(v, 4)),
      calculator("Calculator:", [{ label: `${s}/P₂ =`, ph: "e.g. 0.003", aria: "ratio" }],
        `→ 10 log₁₀(${s}/P₂) =`, r => r > 0 ? 10 * Math.log10(r) : NaN, db)
    ];
  }

  /* ---------- Experiment tables ---------- */
  function renderExperiment(host, exp) {
    const cols = columns(exp);
    const thead = el("thead", {}, el("tr", {}, cols.map(c => el("th", { scope: "col",
      class: c.input ? (c.check ? "th-calc-in" : "th-in") : "", text: c.h }))));
    const tbody = el("tbody");
    let showAnswers = false, graph = null;
    const cells = [];
    LAB.frequencies.forEach(f => {
      const r = rowData(exp.id, f);
      const tr = el("tr"), rowCells = [];
      cols.forEach(c => {
        if (c.input) {
          const inp = el("input", { inputmode: "decimal", "aria-label": `${c.plain} at ${fLabel(f)} GHz`, placeholder: c.ph({ f }) });
          inp.value = r[c.input] || "";
          const mark = c.check ? el("span", { class: "mark", "aria-live": "polite" }) : null;
          const ans = el("div", { class: "ans" });
          inp.addEventListener("input", () => {
            r[c.input] = inp.value.trim();
            inp.classList.toggle("invalid", Number.isNaN(num(inp.value)));
            save(); changed();
            if (c.input === "vd" && graph) graph.follow(inp.value);
          });
          const td = el("td", { class: c.check ? "in calc-in" : "in" }, el("div", { class: "cell" }, inp, mark), ans);
          rowCells.push({ c, td, mark, ans });
          tr.append(td);
        } else {
          const td = el("td", { class: c.guide ? "guide" : (c.carried ? "calc" : "") });
          rowCells.push({ c, td });
          tr.append(td);
        }
      });
      cells.push(rowCells);
      tbody.append(tr);
    });
    function paint() {
      const rows = compute(exp);
      rows.forEach((r, i) => cells[i].forEach(({ c, td, mark, ans }) => {
        if (!c.input) {
          td.textContent = c.show(r);
          if (c.guide) td.classList.toggle("warn-cell", !!r.g.note);
          return;
        }
        if (!c.check) return;
        const st = r[c.check];
        mark.textContent = st === "good" ? "✓" : st === "off" ? "✗" : "";
        mark.className = "mark " + (st || "");
        mark.title = st === "good" ? "Correct" : st === "off"
          ? (c.input === "p" ? "Check your graph reading" : "Check your calculation") : "";
        td.classList.toggle("good", st === "good");
        td.classList.toggle("off", st === "off");
        ans.textContent = showAnswers && ok(r[c.exp]) ? c.expFmt(r[c.exp]) : "";
      }));
    }
    const answersBtn = el("button", { class: "btn secondary small", type: "button", text: "Show expected values",
      onclick: () => { showAnswers = !showAnswers; answersBtn.textContent = showAnswers ? "Hide expected values" : "Show expected values"; paint(); } });
    const formulas = el("div", { class: "formulas" }, el("strong", { text: "Formulas for the columns you calculate. Type your values into the calculator, then copy the result into the table." }),
      el("ul", {}, exp.formulas.map(f => el("li", { html: f }))),
      el("div", { class: "calcs" }, calculators(exp)));
    const layout = el("div", { class: "exp-layout" });
    const left = el("div", { class: "exp-table" }, formulas,
      el("div", { class: "table-wrap" }, el("table", { class: "data" }, thead, tbody)),
      el("div", { class: "btn-row" }, answersBtn,
        el("span", { class: "hint", html: "<span class='mark good'>✓</span> correct &nbsp; <span class='mark off'>✗</span> check again. Graph readings are accepted within 10%." })));
    const right = el("div", { class: "exp-graph" });
    layout.append(left, right);
    host.append(layout);
    graph = mountGraph(right, exp);
    listeners.push(paint, () => graph.refresh());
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

/* Builds the student's results as a Word (.docx) or PDF download, entirely in the browser. */
(function () {
  const LAB = window.LAB;

  function fileBase() {
    return `${LAB.code}_results`;
  }
  // Inside the Claude preview, downloads go through the platform; on GitHub Pages, a normal link.
  const hostDownloads = (window.claude && typeof window.claude.use === "function")
    ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null);
  async function download(blob, name) {
    if (window.claude) {
      const dl = await hostDownloads;
      if (!dl) throw new Error("downloads are not available in this view");
      await dl.save({ filename: name, data: blob });
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const fit = (w, h, maxW, maxH) => { const s = Math.min(maxW / w, maxH / h, 1); return { w: Math.round(w * s), h: Math.round(h * s) }; };
  async function photosFor(section) {
    try { return (await Store.photos(LAB.id)).filter(p => p.section === section); } catch (e) { return []; }
  }

  /* ---------- Word ---------- */
  async function toWord() {
    const d = window.docx, f = getFields();
    const border = { style: d.BorderStyle.SINGLE, size: 4, color: "808080" };
    const borders = { top: border, bottom: border, left: border, right: border };
    const cell = (text, bold, size = 18) => new d.TableCell({ borders, children: [new d.Paragraph({
      alignment: d.AlignmentType.CENTER, children: [new d.TextRun({ text, bold, size })] })] });
    const table = (head, body, size) => new d.Table({ width: { size: 100, type: d.WidthType.PERCENTAGE }, rows: [
      new d.TableRow({ tableHeader: true, children: head.map(h => cell(h, true, size)) }),
      ...body.map(r => new d.TableRow({ children: r.map(v => cell(v, false, size)) }))] });
    const h1 = t => new d.Paragraph({ heading: d.HeadingLevel.HEADING_1, spacing: { before: 360 }, children: [new d.TextRun(t)] });
    const para = (t, opts = {}) => new d.Paragraph({ children: [new d.TextRun({ text: t, ...opts })] });
    const image = (data, type, w, h) => new d.Paragraph({ alignment: d.AlignmentType.CENTER, spacing: { before: 200 },
      children: [new d.ImageRun({ type, data: new Uint8Array(data), transformation: { width: w, height: h } })] });
    async function photos(section, out) {
      for (const p of await photosFor(section)) {
        const b = fit(p.width, p.height, 560, 420);
        out.push(image(p.data, "jpg", b.w, b.h));
        if (p.caption) out.push(new d.Paragraph({ alignment: d.AlignmentType.CENTER, children: [new d.TextRun({ text: p.caption, italics: true, size: 20 })] }));
      }
    }

    const children = [
      new d.Paragraph({ heading: d.HeadingLevel.TITLE, children: [new d.TextRun(`${LAB.title}: results`)] })
    ];
    for (const exp of LAB.experiments) {
      const t = tableFor(exp);
      children.push(h1(exp.title), para(exp.ref, { italics: true, size: 20 }), table(t.head, t.body, 16));
      await photos(exp.id, children);
    }
    children.push(h1("Results across 2.5 to 3.5 GHz"));
    const s = summaryTable();
    children.push(table(s.head, s.body, 16));
    for (const cfg of resultCharts()) {
      const png = await Chart.toPng(cfg);
      children.push(image(png.data, "png", 600, Math.round(600 * png.height / png.width)),
        new d.Paragraph({ alignment: d.AlignmentType.CENTER, children: [new d.TextRun({ text: cfg.title, italics: true, size: 20 })] }));
    }
    children.push(h1("Comments and Conclusions"));
    (f.conclusions || "").split(/\n/).forEach(line => children.push(para(line)));
    await photos("conclusions", children);

    const doc = new d.Document({ creator: "Student", title: `${LAB.title}: results`,
      styles: { default: { document: { run: { font: "Calibri", size: 22 } } } },
      sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 900, right: 900 } } }, children }] });
    return d.Packer.toBlob(doc);
  }

  /* ---------- PDF ---------- */
  // The standard PDF fonts cannot show subscripts, Greek letters or some dashes.
  const plain = s => String(s)
    .replace(/[₀-₉]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x2080 + 48))
    .replace(/Ω/g, "Ohm").replace(/[−–—]/g, "-").replace(/→/g, "->").replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  const dataUrl = (buf, type) => new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(new Blob([buf], { type })); });

  async function toPdf() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "pt", format: "a4" });
    const f = getFields();
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 44;
    let y = M;
    const need = h => { if (y + h > H - M) { doc.addPage(); y = M; } };
    const heading = t => { need(70); doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text(plain(t), M, y); y += 14; };
    const grid = (head, body) => {
      doc.autoTable({ startY: y, margin: { left: M, right: M }, theme: "grid", head: head ? [head.map(plain)] : undefined,
        body: body.map(r => r.map(plain)), styles: { fontSize: 8, halign: "center", valign: "middle", cellPadding: 3 },
        headStyles: { fillColor: [235, 238, 242], textColor: 20 } });
      y = doc.lastAutoTable.finalY + 14;
    };
    async function photos(section) {
      for (const p of await photosFor(section)) {
        const b = fit(p.width, p.height, W - 2 * M, 300);
        need(b.h + 24);
        doc.addImage(await dataUrl(p.data, "image/jpeg"), "JPEG", (W - b.w) / 2, y, b.w, b.h); y += b.h + 12;
        if (p.caption) { doc.setFont("helvetica", "italic"); doc.setFontSize(9.5); doc.text(plain(p.caption), W / 2, y, { align: "center" }); y += 16; }
      }
    }

    doc.setFont("helvetica", "bold"); doc.setFontSize(16);
    doc.text(plain(`${LAB.title}: results`), M, y); y += 26;

    for (const exp of LAB.experiments) {
      const t = tableFor(exp);
      heading(exp.title);
      doc.setFont("helvetica", "italic"); doc.setFontSize(9); doc.text(plain(exp.ref), M, y); y += 8;
      grid(t.plain, t.body);
      await photos(exp.id);
      y += 6;
    }
    heading("Results across 2.5 to 3.5 GHz");
    const s = summaryTable(); grid(s.plain, s.body);
    for (const cfg of resultCharts()) {
      const png = await Chart.toPng(cfg);
      const w = W - 2 * M, h = w * png.height / png.width;
      need(h + 24);
      doc.addImage(await dataUrl(png.data, "image/png"), "PNG", M, y, w, h); y += h + 12;
      doc.setFont("helvetica", "italic"); doc.setFontSize(9.5); doc.text(plain(cfg.title), W / 2, y, { align: "center" }); y += 18;
    }
    heading("Comments and Conclusions");
    y += 4;
    doc.setFont("helvetica", "normal"); doc.setFontSize(10.5);
    doc.splitTextToSize(plain(f.conclusions || ""), W - 2 * M).forEach(l => { need(14); doc.text(l, M, y); y += 14; });
    y += 8;
    await photos("conclusions");
    return doc.output("blob");
  }

  function hook(id, fn, ext) {
    const b = document.getElementById(id);
    if (!b) return;
    b.addEventListener("click", async () => {
      const label = b.textContent; b.disabled = true; b.textContent = "Preparing…";
      try { await download(await fn(), `${fileBase()}.${ext}`); toast("Download ready"); }
      catch (e) { console.error(e); toast(e && e.code === "declined" ? "Download cancelled" : "Sorry, the download failed: " + (e.message || e.code)); }
      finally { b.disabled = false; b.textContent = label; }
    });
  }
  hook("dl-word", toWord, "docx");
  hook("dl-pdf", toPdf, "pdf");
})();

"use client";

// A list as a PDF, ported from Barista's monthly-report export (features/admin/listPdf.ts):
// the app's name small at the top, a title, a line saying what's in it, a summary, ruled rows,
// bold totals and numbered pages. Landscape A4. The columns are the caller's; a # column comes
// first on its own.
//
// pdf-lib's built-in fonts are WinAnsi (Latin-1): fine for English, Swahili and Somali, not for
// Arabic. The wallet keeps its print page for Arabic (see lib/statement.js).

/** pdf-lib's fonts THROW on any character outside WinAnsi, so everything drawn goes through this */
function safe(text) {
  return String(text ?? "")
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[‒–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/·/g, "-")
    .replace(/[   ]/g, " ")
    .replace(/[^\x20-\xFF]/g, "?");
}

/**
 * list: {
 *   appName, title, scopeLabel, summary, note?, fileName (no .pdf),
 *   columns: [{ label, width (share), align?: "left"|"right", muted?, bold? }],
 *   rows: string[][],
 *   tones?: (row index, column index) => "green" | "red" | undefined,
 *   totals?: [{ label, labelColumn, value, valueColumn, tone? }],
 *   labels: { continued, printed, page }   // "(continued)", "printed {date}", "Page {i} of {n}"
 * }
 */
export async function exportListPdf(list) {
  saveBlob(await buildListPdf(list), `${list.fileName}.pdf`);
}

/** the list's PDF, as a Blob (to save, or to share as a file) */
export async function buildListPdf(list) {
  const { PDFDocument, rgb } = await import("pdf-lib");

  const doc = await PDFDocument.create();
  const regular = await doc.embedFont("Helvetica");
  const bold = await doc.embedFont("Helvetica-Bold");
  doc.setTitle(safe(list.title));
  doc.setCreator(safe(list.appName));

  const PAGE = { w: 841.89, h: 595.28 };
  const M = 40;
  const ink = rgb(0.09, 0.09, 0.11);
  const muted = rgb(0.45, 0.45, 0.5);
  const line = rgb(0.85, 0.85, 0.87);
  const TONES = { green: rgb(0.02, 0.5, 0.33), red: rgb(0.72, 0.11, 0.11) };

  // the # column, then the caller's, scaled to the page's width
  const NO_W = 24;
  const share = list.columns.reduce((sum, c) => sum + c.width, 0) || 1;
  const room = PAGE.w - M * 2 - NO_W;
  let x = M + NO_W;
  const cols = list.columns.map((c) => {
    const w = (c.width / share) * room;
    const col = { ...c, x, w };
    x += w;
    return col;
  });

  const ROW_H = 18;
  let page = doc.addPage([PAGE.w, PAGE.h]);
  let y = 0;
  let pageNo = 0;

  const text = (s, xx, yy, opts = {}) => {
    const size = opts.size ?? 9;
    const font = opts.font ?? regular;
    const str = safe(s);
    const drawX = opts.align === "right" && opts.width !== undefined ? xx + opts.width - font.widthOfTextAtSize(str, size) : xx;
    page.drawText(str, { x: drawX, y: yy, size, font, color: opts.color ?? ink });
  };

  /** truncates to fit its column rather than running into the next one */
  const fit = (s, width, font, size = 9) => {
    let str = safe(s);
    if (font.widthOfTextAtSize(str, size) <= width - 6) return str;
    while (str.length > 1 && font.widthOfTextAtSize(`${str}...`, size) > width - 6) str = str.slice(0, -1);
    return `${str}...`;
  };

  const startPage = () => {
    if (pageNo > 0) page = doc.addPage([PAGE.w, PAGE.h]);
    pageNo += 1;
    y = PAGE.h - M;

    if (pageNo === 1) {
      text(list.appName.toUpperCase(), M, y - 4, { size: 8, font: bold, color: muted });
      y -= 22;
      text(list.title, M, y - 10, { size: 17, font: bold });
      y -= 32;
      text(list.scopeLabel, M, y, { size: 9, color: muted });
      y -= 18;
      text(list.summary, M, y, { size: 9, color: muted });
      y -= 18;
      if (list.note) {
        text(list.note, M, y, { size: 8.5, color: TONES.red });
        y -= 18;
      }
      y -= 6;
    } else {
      text(`${list.title} ${list.labels.continued}`, M, y - 8, { size: 10, font: bold });
      y -= 26;
    }

    page.drawLine({ start: { x: M, y: y + 12 }, end: { x: PAGE.w - M, y: y + 12 }, thickness: 0.75, color: ink });
    text("#", M, y, { size: 7.5, font: bold, color: muted });
    for (const c of cols) text(c.label.toUpperCase(), c.x, y, { size: 7.5, font: bold, color: muted, align: c.align, width: c.w });
    y -= 6;
    page.drawLine({ start: { x: M, y }, end: { x: PAGE.w - M, y }, thickness: 0.75, color: ink });
    y -= ROW_H;
  };

  startPage();

  list.rows.forEach((row, i) => {
    if (y < M + ROW_H * 3) startPage();
    text(String(i + 1), M, y, { color: muted });
    cols.forEach((c, j) => {
      const font = c.bold ? bold : regular;
      const tone = list.tones?.(i, j);
      text(fit(row[j] ?? "", c.w, font), c.x, y, { font, color: tone ? TONES[tone] : c.muted ? muted : ink, align: c.align, width: c.w });
    });
    y -= 4;
    page.drawLine({ start: { x: M, y }, end: { x: PAGE.w - M, y }, thickness: 0.4, color: line });
    y -= ROW_H - 4;
  });

  // the totals: a heavy line over the first, then one row each
  (list.totals ?? []).forEach((t, i) => {
    const at = cols[t.labelColumn];
    const under = cols[t.valueColumn];
    if (y < M + ROW_H + 4) startPage();
    if (i === 0) {
      y -= 2;
      page.drawLine({ start: { x: M, y: y + 12 }, end: { x: PAGE.w - M, y: y + 12 }, thickness: 0.75, color: ink });
    }
    if (at) text(t.label, at.x, y, { font: bold });
    if (under) text(t.value, under.x, y, { align: "right", width: under.w, font: bold, color: t.tone ? TONES[t.tone] : ink });
    y -= ROW_H;
  });

  // a footer on every page, numbered once the count is known
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(safe(`${list.appName} - ${list.labels.printed}`), { x: M, y: 24, size: 7.5, font: regular, color: muted });
    const label = safe(list.labels.page.replace("{i}", i + 1).replace("{n}", pages.length));
    p.drawText(label, { x: PAGE.w - M - regular.widthOfTextAtSize(label, 7.5), y: 24, size: 7.5, font: regular, color: muted });
  });

  const bytes = await doc.save();
  // a fresh ArrayBuffer: pdf-lib returns a view onto a larger one
  return new Blob([bytes.slice().buffer], { type: "application/pdf" });
}

/** downloads a Blob as a file */
export function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // revoked later: Safari cancels a download if the URL goes at once
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * One document (a receipt, a bill) as a PDF, in the list's family: the app's name small at the
 * top, the title, a line under it, the amount large, its status, then label / value rows ruled
 * as the list's, a note, and the footer. A5 portrait.
 * doc: { appName, title, subtitle, amount, amountTone?, status, statusTone?, fields: [[label, value]],
 *        note?, printed }
 */
export async function buildDocPdf(spec) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont("Helvetica");
  const bold = await doc.embedFont("Helvetica-Bold");
  doc.setTitle(safe(spec.title));
  doc.setCreator(safe(spec.appName));

  const PAGE = { w: 419.53, h: 595.28 };
  const M = 36;
  const ink = rgb(0.09, 0.09, 0.11);
  const muted = rgb(0.45, 0.45, 0.5);
  const line = rgb(0.85, 0.85, 0.87);
  const TONES = { green: rgb(0.02, 0.5, 0.33), red: rgb(0.72, 0.11, 0.11), amber: rgb(0.7, 0.42, 0.02) };
  const page = doc.addPage([PAGE.w, PAGE.h]);
  const text = (s, x, y, { size = 9, font = regular, color = ink, right = false } = {}) => {
    const str = safe(s);
    page.drawText(str, { x: right ? PAGE.w - M - font.widthOfTextAtSize(str, size) : x, y, size, font, color });
  };
  const fit = (s, width, font, size) => {
    let str = safe(s);
    if (font.widthOfTextAtSize(str, size) <= width) return str;
    while (str.length > 1 && font.widthOfTextAtSize(`${str}...`, size) > width) str = str.slice(0, -1);
    return `${str}...`;
  };

  let y = PAGE.h - M;
  text(spec.appName.toUpperCase(), M, y - 4, { size: 8, font: bold, color: muted });
  y -= 22;
  text(spec.title, M, y - 10, { size: 17, font: bold });
  y -= 28;
  if (spec.subtitle) text(spec.subtitle, M, y, { size: 9, color: muted });
  y -= 16;
  page.drawLine({ start: { x: M, y }, end: { x: PAGE.w - M, y }, thickness: 0.75, color: ink });

  // the amount, large, and its status beside it
  y -= 36;
  text(spec.amount, M, y, { size: 24, font: bold, color: spec.amountTone ? TONES[spec.amountTone] : ink });
  if (spec.status) text(spec.status, 0, y + 6, { size: 10, font: bold, color: spec.statusTone ? TONES[spec.statusTone] : muted, right: true });
  y -= 22;
  page.drawLine({ start: { x: M, y }, end: { x: PAGE.w - M, y }, thickness: 0.75, color: ink });

  // the details: the label left, the value right
  const LABEL_W = 110;
  y -= 18;
  for (const [label, value] of spec.fields) {
    if (value === undefined || value === null || value === "") continue;
    text(String(label).toUpperCase(), M, y, { size: 7.5, font: bold, color: muted });
    text(fit(String(value), PAGE.w - M * 2 - LABEL_W, regular, 9.5), 0, y, { size: 9.5, right: true });
    y -= 7;
    page.drawLine({ start: { x: M, y }, end: { x: PAGE.w - M, y }, thickness: 0.4, color: line });
    y -= 15;
  }

  if (spec.note) {
    y -= 6;
    text(fit(spec.note, PAGE.w - M * 2, regular, 8.5), M, y, { size: 8.5, color: TONES.red });
  }

  text(`${spec.appName} - ${spec.printed}`, M, 24, { size: 7.5, color: muted });

  const bytes = await doc.save();
  return new Blob([bytes.slice().buffer], { type: "application/pdf" });
}

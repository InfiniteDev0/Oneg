"use client";

// The wallet's statement, for the transactions shown (whatever is filtered):
//   CSV  date, time, what, details, category, kind, method, amount (KES), demo — opens in Excel or
//        Sheets (a UTF-8 mark first, so Swahili, Somali and Arabic text comes out right)
//   PDF  a real file laid out as Barista's reports (downloadStatementPdf); for Arabic, whose letters
//        the PDF's fonts can't draw, a statement page handed to the print dialog (printStatement)

import { categoryOf } from "./wallet";

const csvCell = (v) => {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// today's date, local (not UTC: just after midnight in Nairobi is still yesterday in UTC)
const stamp = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** w: the statement's words; cats: category names; lang: for dates */
export function downloadCsv(transactions, w, cats, lang) {
  save(csvBlob(transactions, w, cats, lang), `oneg-wallet-statement-${stamp()}.csv`);
}

function csvBlob(transactions, w, cats, lang) {
  const head = [w.cols.date, w.cols.time, w.cols.what, w.cols.details, w.cols.category, w.cols.kind, w.cols.method, w.cols.amount, w.cols.demo];
  const lines = transactions.map((tx) => {
    const at = new Date(tx.at);
    return [
      at.toLocaleDateString(lang, { year: "numeric", month: "2-digit", day: "2-digit" }),
      at.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }),
      tx.title,
      tx.sub,
      cats[categoryOf(tx)] ?? "",
      w.kinds[tx.type] ?? tx.type,
      tx.method ?? "",
      tx.amount,
      tx.demo ? w.yes : "",
    ]
      .map(csvCell)
      .join(",");
  });
  const csv = "﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n") + "\r\n";
  return new Blob([csv], { type: "text/csv;charset=utf-8" });
}

/**
 * The statement as a real PDF file (Barista's report layout, lib/list-pdf.js): Oneg small at the
 * top, the title, who and which period, the summary, every line ruled, money out and in as totals,
 * numbered pages. Not for Arabic (the PDF fonts are Latin only): that uses printStatement.
 * methods: { mpesa, card, wallet } labels; scope: what's filtered beyond the dates, e.g. "Pharmacy".
 */
export async function downloadStatementPdf(transactions, w, cats, lang, opts) {
  const { exportListPdf } = await import("./list-pdf");
  await exportListPdf(statementList(transactions, w, cats, lang, opts));
}

/**
 * shares the statement through the share sheet: the PDF (the CSV for Arabic, which the PDF can't
 * draw), with a line of totals; "shared" | "copied" | "cancelled" | "failed"
 */
export async function shareStatement(transactions, w, cats, lang, opts) {
  const { shareFile } = await import("./receipt");
  const list = statementList(transactions, w, cats, lang, opts);
  let file;
  if (lang === "ar") {
    file = new File([csvBlob(transactions, w, cats, lang)], `${list.fileName}.csv`, { type: "text/csv" });
  } else {
    const { buildListPdf } = await import("./list-pdf");
    file = new File([await buildListPdf(list)], `${list.fileName}.pdf`, { type: "application/pdf" });
  }
  return shareFile(file, { title: w.title, text: [w.title, list.scopeLabel, list.summary].join("\n") });
}

function statementList(transactions, w, cats, lang, { name, period, scope, methods }) {
  const money = (n) => `KES ${Math.abs(n).toLocaleString(lang, { maximumFractionDigits: 0 })}`;
  const moneyIn = transactions.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const moneyOut = transactions.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
  const AMOUNT = 6;
  return {
    appName: "Oneg",
    title: w.title,
    scopeLabel: [name, period, scope].filter(Boolean).join("  |  "),
    summary: `${w.count}: ${transactions.length}  |  ${w.out}: ${money(moneyOut)}  |  ${w.in}: ${money(moneyIn)}`,
    note: transactions.some((t) => t.demo) ? w.demoNote : undefined,
    fileName: `oneg-wallet-statement-${stamp()}`,
    columns: [
      { label: w.cols.date, width: 11 },
      { label: w.cols.time, width: 7, muted: true },
      { label: w.cols.what, width: 22, bold: true },
      { label: w.cols.details, width: 24, muted: true },
      { label: w.cols.category, width: 13 },
      { label: w.cols.method, width: 9, muted: true },
      { label: w.cols.amount, width: 14, align: "right", bold: true },
    ],
    rows: transactions.map((tx) => {
      const at = new Date(tx.at);
      return [
        at.toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" }),
        at.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }),
        tx.title,
        tx.sub,
        cats[categoryOf(tx)] ?? "",
        methods[tx.method] ?? methods.wallet,
        `${tx.amount > 0 ? "+" : "-"}${money(tx.amount)}`,
      ];
    }),
    // money in, green
    tones: (i, j) => (j === AMOUNT && transactions[i].amount > 0 ? "green" : undefined),
    totals: [
      { label: w.out, labelColumn: 2, value: `-${money(moneyOut)}`, valueColumn: AMOUNT },
      { label: w.in, labelColumn: 2, value: `+${money(moneyIn)}`, valueColumn: AMOUNT, tone: "green" },
    ],
    labels: {
      continued: w.continued,
      printed: w.printed.replace("{date}", new Date().toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" })),
      page: w.page,
    },
  };
}

/** opens the statement page and the print dialog (Save as PDF); false if the window was blocked */
export function printStatement(transactions, w, cats, lang, { name, period, dir = "ltr" }) {
  const money = (n) => `KES ${Math.abs(n).toLocaleString(lang)}`;
  const moneyIn = transactions.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const moneyOut = transactions.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
  const rows = transactions
    .map((tx) => {
      const at = new Date(tx.at);
      return `<tr>
        <td>${esc(at.toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" }))}<br><span class="muted">${esc(at.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }))}</span></td>
        <td><strong>${esc(tx.title)}</strong><br><span class="muted">${esc(tx.sub)}</span></td>
        <td>${esc(cats[categoryOf(tx)] ?? "")}</td>
        <td class="num ${tx.amount > 0 ? "in" : ""}">${tx.amount > 0 ? "+" : "−"}${esc(money(tx.amount))}${tx.demo ? `<br><span class="muted">${esc(w.demo)}</span>` : ""}</td>
      </tr>`;
    })
    .join("");
  const html = `<!doctype html><html lang="${esc(lang)}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(w.title)}</title>
<style>
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #111; margin: 32px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .muted { color: #666; font-size: 12px; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #111; padding-bottom: 12px; margin-bottom: 16px; }
  .totals { display: flex; gap: 32px; margin: 0 0 16px; }
  .totals b { display: block; font-size: 18px; }
  .demo { background: #fff4d6; border: 1px solid #f0d58a; padding: 8px 12px; border-radius: 6px; font-size: 12px; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th { text-align: start; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #666; border-bottom: 1px solid #ccc; padding: 8px 6px; }
  td { border-bottom: 1px solid #eee; padding: 8px 6px; vertical-align: top; }
  .num { text-align: end; white-space: nowrap; }
  .in { color: #0a7d3c; }
  @media print { body { margin: 16mm; } }
</style></head><body>
  <div class="head">
    <div><h1>${esc(w.title)}</h1><div class="muted">${esc(name)} · ${esc(period)}</div></div>
    <div class="muted" style="text-align:end">Oneg<br>${esc(w.generated)} ${esc(new Date().toLocaleString(lang))}</div>
  </div>
  <div class="totals">
    <div><span class="muted">${esc(w.in)}</span><b class="in">+${esc(money(moneyIn))}</b></div>
    <div><span class="muted">${esc(w.out)}</span><b>−${esc(money(moneyOut))}</b></div>
    <div><span class="muted">${esc(w.count)}</span><b>${transactions.length}</b></div>
  </div>
  ${transactions.some((t) => t.demo) ? `<div class="demo">${esc(w.demoNote)}</div>` : ""}
  <table><thead><tr><th>${esc(w.cols.date)}</th><th>${esc(w.cols.what)}</th><th>${esc(w.cols.category)}</th><th class="num">${esc(w.cols.amount)}</th></tr></thead>
  <tbody>${rows || `<tr><td colspan="4" class="muted">${esc(w.empty)}</td></tr>`}</tbody></table>
  <script>window.addEventListener("load", () => setTimeout(() => window.print(), 200));</script>
</body></html>`;
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

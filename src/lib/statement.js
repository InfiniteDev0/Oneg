"use client";

// The wallet's statement, for the transactions shown (whatever is filtered):
//   CSV  date, time, what, details, category, kind, method, amount (KES), demo — opens in Excel or
//        Sheets (a UTF-8 mark first, so Swahili, Somali and Arabic text comes out right)
//   PDF  a plain statement page (who, the period, money in and out, then every line) opened in a
//        new window and handed to the print dialog, where "Save as PDF" makes the file

import { categoryOf } from "./wallet";

const csvCell = (v) => {
  const s = String(v ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const stamp = () => new Date().toISOString().slice(0, 10);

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
  save(new Blob([csv], { type: "text/csv;charset=utf-8" }), `oneg-wallet-statement-${stamp()}.csv`);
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

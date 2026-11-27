"use client";

// A receipt (for a transaction) or a bill, as one document to download or share:
//   download  a PDF in Barista's report style (lib/list-pdf.js buildDocPdf); for Arabic, whose
//             letters the PDF's fonts can't draw, a page handed to the print dialog
//   share     the phone's share sheet (WhatsApp, email…) with the PDF attached where it can take
//             files, the details as text where it can't, and copied to paste when there's no share
//             sheet at all (most desktop browsers)
// The statement shares the same way (shareFile).

import { currentProfile } from "./account";
import { categoryOf, kes } from "./wallet";

const day = (d, lang) => d.toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" });
const dateTime = (d, lang) => `${day(d, lang)}, ${d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}`;
// the id's last 8 letters and digits: unique enough to quote, short enough to read out
const ref = (id) => String(id ?? "").replace(/[^a-z0-9]/gi, "").slice(-8).toUpperCase();
const localDay = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const methodOf = (w, method) => (method === "mpesa" ? "M-Pesa" : method === "card" ? w.filters.card : w.filters.wallet);

/** a transaction's receipt; w: the wallet's words */
export function txDoc(tx, w, lang) {
  const d = w.docs;
  const at = new Date(tx.at);
  return {
    title: d.titles[tx.type] ?? d.receipt,
    subtitle: `${d.fields.ref} ${ref(tx.id)}  |  ${dateTime(at, lang)}`,
    amount: `${tx.amount > 0 ? "+" : "-"}${kes(tx.amount, lang)}`,
    amountTone: tx.amount > 0 ? "green" : undefined,
    status: d.status.done,
    statusTone: "green",
    fields: [
      [d.fields.for, tx.title],
      [d.fields.details, tx.sub],
      [d.fields.when, dateTime(at, lang)],
      [d.fields.category, w.categories[categoryOf(tx)]],
      [d.fields.method, methodOf(w, tx.method)],
      [d.fields.account, currentProfile().name],
      [d.fields.ref, ref(tx.id)],
    ],
    note: tx.demo ? w.statement.demoNote : undefined,
    fileName: `oneg-receipt-${ref(tx.id).toLowerCase()}`,
  };
}

/** a bill; paid ones read as paid */
export function billDoc(bill, w, lang) {
  const d = w.docs;
  const days = Math.round((localDay(bill.due) - new Date(new Date().toDateString())) / 86400000);
  const isPaid = bill.status === "paid";
  return {
    title: d.bill,
    subtitle: `${d.fields.ref} ${ref(bill.id)}  |  ${bill.from}`,
    amount: kes(bill.amount, lang),
    status: isPaid ? d.status.paid : days < 0 ? d.status.overdue : d.status.due,
    statusTone: isPaid ? "green" : days < 0 ? "red" : "amber",
    fields: [
      [d.fields.for, bill.title],
      [d.fields.from, bill.from],
      [d.fields.category, w.categories[bill.category]],
      [d.fields.due, day(localDay(bill.due), lang)],
      [d.fields.paidOn, isPaid && bill.paidAt ? dateTime(new Date(bill.paidAt), lang) : ""],
      [d.fields.account, currentProfile().name],
      [d.fields.ref, ref(bill.id)],
    ],
    note: bill.sample || bill.demo ? w.statement.demoNote : undefined,
    fileName: `oneg-bill-${ref(bill.id).toLowerCase()}`,
  };
}

const printedLine = (w, lang) => w.statement.printed.replace("{date}", day(new Date(), lang));

async function pdfOf(doc, w, lang) {
  const { buildDocPdf } = await import("./list-pdf");
  return buildDocPdf({ ...doc, appName: "Oneg", printed: printedLine(w, lang) });
}

/** the document as words, for sharing as text */
const asText = (doc) =>
  [`${doc.title}: ${doc.amount} (${doc.status})`, ...doc.fields.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`), doc.note, "Oneg"]
    .filter(Boolean)
    .join("\n");

/** downloads it: a PDF, or (Arabic) the print page; false if that window was blocked */
export async function downloadDoc(doc, w, lang) {
  if (lang === "ar") return printDoc(doc, w, lang);
  const { saveBlob } = await import("./list-pdf");
  saveBlob(await pdfOf(doc, w, lang), `${doc.fileName}.pdf`);
  return true;
}

/** shares it; "shared" | "copied" | "cancelled" | "failed" */
export async function shareDoc(doc, w, lang) {
  const file = lang === "ar" ? null : new File([await pdfOf(doc, w, lang)], `${doc.fileName}.pdf`, { type: "application/pdf" });
  return shareFile(file, { title: doc.title, text: asText(doc) });
}

/**
 * shares a file through the share sheet, with text beside it; without file sharing, the text;
 * without a share sheet, the text copied
 */
export async function shareFile(file, { title, text }) {
  try {
    if (file && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title, text });
      return "shared";
    }
    if (navigator.share) {
      await navigator.share({ title, text });
      return "shared";
    }
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch (err) {
    return err?.name === "AbortError" ? "cancelled" : "failed";
  }
}

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** the print page (for Arabic): the same layout, right to left */
function printDoc(doc, w, lang) {
  const rows = doc.fields
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`)
    .join("");
  const tone = { green: "#058055", red: "#b81c1c", amber: "#b36b05" };
  const html = `<!doctype html><html lang="${esc(lang)}" dir="${lang === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><title>${esc(doc.title)}</title>
<style>
  body { font-family: system-ui, "Segoe UI", Tahoma, sans-serif; color: #17171c; margin: 40px auto; max-width: 520px; }
  .app { font-size: 11px; font-weight: 700; color: #73737f; letter-spacing: .08em; }
  h1 { font-size: 24px; margin: 10px 0 4px; }
  .sub { color: #73737f; font-size: 12px; padding-bottom: 12px; border-bottom: 1px solid #17171c; }
  .amount { display: flex; justify-content: space-between; align-items: baseline; padding: 18px 0 12px; border-bottom: 1px solid #17171c; }
  .amount b { font-size: 30px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
  th { text-align: start; font-size: 10px; text-transform: uppercase; color: #73737f; padding: 10px 0; border-bottom: 1px solid #d9d9de; font-weight: 700; }
  td { text-align: end; padding: 10px 0; border-bottom: 1px solid #d9d9de; }
  .note { color: #b81c1c; font-size: 12px; margin-top: 12px; }
  .foot { color: #73737f; font-size: 10px; margin-top: 32px; }
</style></head><body>
  <div class="app">ONEG</div>
  <h1>${esc(doc.title)}</h1>
  <div class="sub">${esc(doc.subtitle)}</div>
  <div class="amount"><b style="color:${tone[doc.amountTone] ?? "#17171c"}">${esc(doc.amount)}</b><strong style="color:${tone[doc.statusTone] ?? "#73737f"}">${esc(doc.status)}</strong></div>
  <table>${rows}</table>
  ${doc.note ? `<div class="note">${esc(doc.note)}</div>` : ""}
  <div class="foot">Oneg - ${esc(printedLine(w, lang))}</div>
  <script>window.addEventListener("load", () => setTimeout(() => window.print(), 200));</script>
</body></html>`;
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.open();
  win.document.write(html);
  win.document.close();
  return true;
}

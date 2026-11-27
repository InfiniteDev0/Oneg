"use client";

// The Oneg Health Care Wallet, as a demo until payments are connected (M-Pesa, cards, banks): kept
// in this browser, starting at KES 0. Every movement is marked demo; no real money moves.
//   card          its tier (black is Standard; then bronze, silver, gold, platinum), a number made
//                 once for this demo (Oneg's own "8804…" range, not a real card network's), expiry, CVV
//   balance       in whole Kenyan shillings
//   transactions  [{ id, type, amount (+ in, − out), title, sub, method, at (ISO) }]

import { useSyncExternalStore } from "react";

const KEY = "oneg:wallet.v1";
const CHANGED = "oneg:wallet-changed";

export const TIERS = ["black", "bronze", "silver", "gold", "platinum"];
export const LIMITS = { min: 50, max: 150000 }; // per movement, in KES
export const PRESETS = [500, 1000, 2500, 5000];
export const TYPES = ["topup", "send", "pay", "withdraw"];

const digits = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");
function freshWallet() {
  const now = new Date();
  return {
    tier: "black",
    card: { number: `8804${digits(12)}`, expiry: `${String(now.getMonth() + 1).padStart(2, "0")}/${String((now.getFullYear() + 4) % 100).padStart(2, "0")}`, cvv: digits(3) },
    balance: 0,
    transactions: [],
  };
}

let cache = { raw: undefined, value: null };
const SERVER = { tier: "black", card: { number: "8804000000000000", expiry: "--/--", cvv: "000" }, balance: 0, transactions: [] };
export function readWallet() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // storage blocked
  }
  if (raw === cache.raw && cache.value) return cache.value;
  let value = null;
  try {
    value = raw ? JSON.parse(raw) : null;
  } catch {
    value = null;
  }
  if (!value || !value.card || typeof value.balance !== "number" || !Array.isArray(value.transactions)) {
    // the first time (or a broken copy): a new demo wallet, kept
    value = freshWallet();
    try {
      window.localStorage.setItem(KEY, JSON.stringify(value));
      raw = window.localStorage.getItem(KEY);
    } catch {
      // not kept: a new one each visit
    }
  }
  cache = { raw, value };
  return value;
}
function write(wallet) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(wallet));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}
function subscribe(onChange) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}
export const useWallet = () => useSyncExternalStore(subscribe, readWallet, () => SERVER);

/** "KES 1,500" in the app's language */
export const kes = (n, lang) => `KES ${Math.abs(n).toLocaleString(lang, { maximumFractionDigits: 0 })}`;

/**
 * Move money (demo): a top up adds, the rest take away (never below zero). Returns the
 * transaction, or { error: "amount" | "balance" }.
 */
export function move({ type, amount, title, sub = "", method = "" }) {
  const n = Math.round(Number(amount));
  if (!TYPES.includes(type) || !Number.isFinite(n) || n < LIMITS.min || n > LIMITS.max) return { error: "amount" };
  const wallet = readWallet();
  const signed = type === "topup" ? n : -n;
  if (wallet.balance + signed < 0) return { error: "balance" };
  const tx = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    type,
    amount: signed,
    title: String(title).slice(0, 80),
    sub: String(sub).slice(0, 120),
    method,
    demo: true,
    at: new Date().toISOString(),
  };
  write({ ...wallet, balance: wallet.balance + signed, transactions: [tx, ...wallet.transactions].slice(0, 500) });
  return { tx };
}

// ---- bills: what's owed for care, paid from the wallet
// { id, title, from, category, amount, due ("YYYY-MM-DD"), status: "due" | "paid", paidAt?, sample? }

export const BILL_CATEGORIES = ["consultation", "lab", "pharmacy", "therapy", "insurance", "hospital"];
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysFrom = (n, hour = 10, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, minute, 0, 0);
  return d;
};

/** pay a bill from the wallet: { tx } or { error: "balance" | "paid" | "missing" } */
export function payBill(id, titleFor) {
  const wallet = readWallet();
  const bill = (wallet.bills ?? []).find((b) => b.id === id);
  if (!bill) return { error: "missing" };
  if (bill.status === "paid") return { error: "paid" };
  if (wallet.balance < bill.amount) return { error: "balance" };
  const result = move({ type: "pay", amount: bill.amount, title: titleFor(bill), sub: bill.from, method: "bill" });
  if (result.error) return result;
  const after = readWallet();
  write({
    ...after,
    // the payment shows what it was for
    transactions: after.transactions.map((t) => (t.id === result.tx.id ? { ...t, category: bill.category } : t)),
    bills: (after.bills ?? []).map((b) => (b.id === id ? { ...b, status: "paid", paidAt: new Date().toISOString() } : b)),
  });
  return result;
}

/**
 * Demo data: a fortnight of typical health spending and a few bills, all marked sample (and
 * demo), so the wallet can be tried without topping up first. `words` names them in the app's
 * language. Clearing takes away only the samples; your own demo movements stay.
 */
export function loadDemo(words) {
  const wallet = readWallet();
  const CATEGORY = { pharmacy: "pharmacy", pharmacy2: "pharmacy", consult: "consultation", lab: "lab", physio: "therapy" };
  const tx = (n, hour, minute, type, amount, key, method) => ({
    id: `sample-${key}`,
    type,
    amount: type === "topup" ? amount : -amount,
    title: words.tx[key].title,
    sub: words.tx[key].sub,
    method,
    category: CATEGORY[key],
    demo: true,
    sample: true,
    at: daysFrom(n, hour, minute).toISOString(),
  });
  const transactions = [
    tx(0, 9, 12, "pay", 850, "pharmacy", "wallet"),
    tx(0, 8, 40, "topup", 3000, "topup1", "mpesa"),
    tx(-1, 18, 5, "pay", 1500, "consult", "wallet"),
    tx(-1, 11, 30, "send", 1000, "family", "mpesa"),
    tx(-3, 16, 20, "pay", 2200, "lab", "wallet"),
    tx(-5, 10, 0, "pay", 2500, "physio", "wallet"),
    tx(-6, 19, 45, "topup", 8000, "topup2", "card"),
    tx(-9, 14, 10, "pay", 600, "pharmacy2", "wallet"),
    tx(-12, 9, 0, "topup", 2000, "topup3", "mpesa"),
  ];
  const sampleTotal = transactions.reduce((sum, t) => sum + t.amount, 0);
  const bill = (key, category, amount, due, status = "due") => ({
    id: `sample-bill-${key}`,
    title: words.bills[key].title,
    from: words.bills[key].from,
    category,
    amount,
    due: isoDay(daysFrom(due)),
    status,
    sample: true,
    ...(status === "paid" ? { paidAt: daysFrom(-3, 16, 20).toISOString() } : {}),
  });
  const bills = [
    bill("lab", "lab", 1800, -2),
    bill("therapy", "therapy", 4500, 3),
    bill("insurance", "insurance", 2500, 12),
    bill("dental", "consultation", 3200, -3, "paid"),
  ];
  const own = wallet.transactions.filter((t) => !t.sample);
  const ownBills = (wallet.bills ?? []).filter((b) => !b.sample);
  write({
    ...wallet,
    balance: Math.max(0, own.reduce((sum, t) => sum + t.amount, 0) + sampleTotal),
    transactions: [...own, ...transactions].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    bills: [...ownBills, ...bills],
    demoLoaded: true,
    // shown once: the wallet doesn't fill itself again after you clear it
    demoSeen: true,
  });
}
export function clearDemo() {
  const wallet = readWallet();
  const own = wallet.transactions.filter((t) => !t.sample);
  write({
    ...wallet,
    balance: Math.max(0, own.reduce((sum, t) => sum + t.amount, 0)),
    transactions: own,
    bills: (wallet.bills ?? []).filter((b) => !b.sample),
    demoLoaded: false,
    demoSeen: true,
  });
}

// ---- categories: what money went on (or came from)
// care: consultation, lab, pharmacy, therapy, insurance, hospital (and other care paid with Pay)
// the rest: family (sent), withdraw, topup
export const SPEND_CATEGORIES = ["consultation", "lab", "pharmacy", "therapy", "insurance", "hospital", "other", "family", "withdraw"];
export function categoryOf(tx) {
  if (tx.category) return tx.category;
  if (tx.type === "topup") return "topup";
  if (tx.type === "send") return "family";
  if (tx.type === "withdraw") return "withdraw";
  if (tx.method === "doctor") return "consultation";
  if (tx.method === "hospital") return "hospital";
  return "other";
}

/** a Kenyan mobile number as typed → "2547XXXXXXXX", or null */
export function mpesaNumber(s) {
  const d = String(s ?? "").replace(/\D/g, "");
  if (/^(?:254|0)?(7|1)\d{8}$/.test(d)) return `254${d.slice(-9)}`;
  return null;
}

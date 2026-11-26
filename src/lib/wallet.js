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

/** a Kenyan mobile number as typed → "2547XXXXXXXX", or null */
export function mpesaNumber(s) {
  const d = String(s ?? "").replace(/\D/g, "");
  if (/^(?:254|0)?(7|1)\d{8}$/.test(d)) return `254${d.slice(-9)}`;
  return null;
}

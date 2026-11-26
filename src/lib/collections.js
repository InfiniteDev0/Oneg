"use client";

// Collections: what you keep to come back to: hospitals, universities, books, courses and
// Educational topics (your doctors live in My doctors, lib/my-doctors.js, with their hours, and
// show in Collections too). Each one { id: "type:key", type, key, name, sub, href, savedAt }.
// Kept on this device until accounts are on Supabase.

import { useSyncExternalStore } from "react";

const KEY = "oneg:collections.v1";
const CHANGED = "oneg:collections-changed";
export const TYPES = ["doctor", "hospital", "university", "book", "course", "topic"];

let cache = { raw: undefined, value: [] };
const NONE = [];
export function readSaved() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    // storage blocked
  }
  if (raw === cache.raw) return cache.value;
  let value = NONE;
  try {
    const list = raw ? JSON.parse(raw) : NONE;
    value = Array.isArray(list) ? list : NONE;
  } catch {
    // a broken copy: none
  }
  cache = { raw, value };
  return value;
}
function write(list) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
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
export const useSaved = () => useSyncExternalStore(subscribe, readSaved, () => NONE);

export const savedId = (type, key) => `${type}:${key}`;

// ---- your own categories (tabs of their own): [{ id, name }]; their things have type "cat:<id>"

const CATS_KEY = "oneg:collections-cats.v1";
let catsCache = { raw: undefined, value: [] };
export function readCats() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(CATS_KEY);
  } catch {
    // storage blocked
  }
  if (raw === catsCache.raw) return catsCache.value;
  let value = NONE;
  try {
    const list = raw ? JSON.parse(raw) : NONE;
    value = Array.isArray(list) ? list : NONE;
  } catch {
    // a broken copy: none
  }
  catsCache = { raw, value };
  return value;
}
function writeCats(list) {
  try {
    window.localStorage.setItem(CATS_KEY, JSON.stringify(list));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(CHANGED));
  return true;
}
export const useCats = () => useSyncExternalStore(subscribe, readCats, () => NONE);
export function addCat(name) {
  const clean = name.trim().slice(0, 40);
  if (!clean) return null;
  const cat = { id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()), name: clean };
  writeCats([...readCats(), cat]);
  return cat;
}
/** the category and what's in it, gone (returned, to put back) */
export function removeCat(id) {
  const cat = readCats().find((c) => c.id === id) ?? null;
  const things = readSaved().filter((x) => x.type === `cat:${id}`);
  writeCats(readCats().filter((c) => c.id !== id));
  write(readSaved().filter((x) => x.type !== `cat:${id}`));
  return cat ? { cat, things } : null;
}
export function restoreCat({ cat, things }) {
  writeCats([...readCats(), cat]);
  write([...things, ...readSaved()]);
}

/** keep it, or let it go if it's kept already; returns true when it's now kept */
export function toggleSaved({ type, key, name, sub = "", href = "" }) {
  const id = savedId(type, key);
  const list = readSaved();
  if (list.some((x) => x.id === id)) {
    write(list.filter((x) => x.id !== id));
    return false;
  }
  write([{ id, type, key, name, sub, href, savedAt: Date.now() }, ...list]);
  return true;
}
/** add one of your own, or change it (by its id) */
export function upsertSaved({ id, type, name, sub = "", href = "" }) {
  const list = readSaved();
  const key = id ? id.slice(type.length + 1) : crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  const item = { id: id ?? savedId(type, key), type, key, name: name.trim().slice(0, 120), sub: sub.trim().slice(0, 160), href: href.trim(), own: true, savedAt: Date.now() };
  const at = list.findIndex((x) => x.id === item.id);
  write(at >= 0 ? list.map((x) => (x.id === item.id ? { ...x, ...item, savedAt: x.savedAt } : x)) : [item, ...list]);
  return item;
}
export function unsave(id) {
  const gone = readSaved().find((x) => x.id === id) ?? null;
  write(readSaved().filter((x) => x.id !== id));
  return gone;
}
export function restore(item) {
  if (!item || readSaved().some((x) => x.id === item.id)) return;
  write([item, ...readSaved()]);
}

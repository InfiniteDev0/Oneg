"use client";

// My doctors: the doctors you keep (saved from search, from a doctor's page, or added by hand),
// each with when they see patients, so the planner knows when they're free:
//   { id, name, specialty, place, photo?, hours: { "1": [[540, 1020]], … } }
// photo: a small square picture (a data: URL, made by photoFrom), kept with the doctor.
// Optional: years (of experience), feeFrom / feeTo (the consultation fee in KES), online (they
// also see patients online), phone (to call or message them).
// hours: by weekday (0 Sunday … 6 Saturday), each a list of [from, to] in minutes after midnight.
// Kept on this device until accounts (and doctors' own Oneg calendars) are on Supabase.

import { useSyncExternalStore } from "react";
import { addDays, dayKey, fromDayKey } from "./planner";

const KEY = "oneg:my-doctors.v1";
const CHANGED = "oneg:my-doctors-changed";

// a weekday, 9 to 5
export const DEFAULT_HOURS = { 1: [[540, 1020]], 2: [[540, 1020]], 3: [[540, 1020]], 4: [[540, 1020]], 5: [[540, 1020]] };

let cache = { raw: undefined, value: [] };
const NONE = [];
export function readDoctors() {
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
export const useDoctors = () => useSyncExternalStore(subscribe, readDoctors, () => NONE);

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

/** keep a doctor (or update one already kept, by id); returns it */
export function saveDoctor(doc) {
  const next = {
    id: doc.id ?? newId(),
    name: String(doc.name ?? "").trim().slice(0, 80),
    specialty: String(doc.specialty ?? "").trim().slice(0, 80),
    place: String(doc.place ?? "").trim().slice(0, 120),
    hours: doc.hours ?? DEFAULT_HOURS,
    photo: isPhoto(doc.photo) ? doc.photo : undefined,
    years: whole(doc.years, 70),
    feeFrom: whole(doc.feeFrom, 10_000_000),
    feeTo: whole(doc.feeTo, 10_000_000),
    online: Boolean(doc.online),
    phone: String(doc.phone ?? "").replace(/[^\d+ ]/g, "").trim().slice(0, 20) || undefined,
  };
  if (!next.name) return null;
  const list = readDoctors();
  const at = list.findIndex((d) => d.id === next.id);
  write(at >= 0 ? list.map((d) => (d.id === next.id ? next : d)) : [...list, next]);
  return next;
}
// a whole number from 0 to max, or undefined (left blank, or not a number)
const whole = (x, max) => {
  const n = Math.round(Number(x));
  return x === "" || x == null || !Number.isFinite(n) || n < 0 ? undefined : Math.min(n, max);
};

// a picture small enough to keep in the browser (well under its few megabytes)
const isPhoto = (x) => typeof x === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(x) && x.length < 150_000;

/** a phone number to dial ("tel:+254712…") and for WhatsApp (digits only, Kenya's 07… as 2547…) */
export function phoneLinks(phone) {
  const digits = String(phone ?? "").replace(/[^\d+]/g, "");
  if (digits.replace(/\D/g, "").length < 7) return null;
  const intl = digits.startsWith("+") ? digits.slice(1) : digits.startsWith("0") ? `254${digits.slice(1)}` : digits;
  return { tel: `tel:${digits}`, whatsapp: `https://wa.me/${intl}` };
}

/** a picked image file → a 192px square (the middle of it), as a JPEG data: URL; null if unreadable */
export async function photoFrom(file) {
  if (!file?.type?.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const SIZE = 192;
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
    bitmap.close?.();
    const url = canvas.toDataURL("image/jpeg", 0.85);
    return isPhoto(url) ? url : null;
  } catch {
    return null;
  }
}

export function removeDoctor(id) {
  const gone = readDoctors().find((d) => d.id === id) ?? null;
  write(readDoctors().filter((d) => d.id !== id));
  return gone;
}
export const isSaved = (id) => readDoctors().some((d) => d.id === id);

// ---- when they're free

/** the doctor's hours on a day: [[from, to], …] in minutes */
export const hoursOn = (doc, date) => doc.hours?.[date.getDay()] ?? [];

/** within their hours on that day, and not over another plan with them */
export function isFree(doc, events, date, start, end, ignoreId) {
  const within = hoursOn(doc, date).some(([from, to]) => start >= from && end <= to);
  if (!within) return false;
  const key = dayKey(date);
  return !events.some(
    (e) =>
      e.id !== ignoreId &&
      e.doctorId === doc.id &&
      e.date === key &&
      start < e.endHour * 60 + e.endMin &&
      end > e.startHour * 60 + e.startMin
  );
}

/** the first free slot of `length` minutes from `from` on, within 28 days: { date, start } or null */
export function nextFree(doc, events, from = new Date(), length = 30, ignoreId) {
  for (let i = 0; i < 28; i++) {
    const day = addDays(new Date(from.getFullYear(), from.getMonth(), from.getDate()), i);
    const earliest = i === 0 ? Math.ceil((from.getHours() * 60 + from.getMinutes()) / 15) * 15 : 0;
    for (const [a, b] of hoursOn(doc, day)) {
      for (let s = Math.max(a, earliest); s + length <= b; s += 15) {
        if (isFree(doc, events, day, s, s + length, ignoreId)) return { date: day, start: s };
      }
    }
  }
  return null;
}

/** right now: { now: true, until } while they're seeing patients, else { now: false } */
export function availableNow(doc, now = new Date()) {
  const m = now.getHours() * 60 + now.getMinutes();
  const range = hoursOn(doc, now).find(([a, b]) => m >= a && m < b);
  return range ? { now: true, until: range[1] } : { now: false };
}

/** "Mon–Fri 9:00 AM – 5:00 PM" style, in the app's language: each run of days with the same hours */
export function hoursSummary(doc, lang, closedLabel) {
  const name = (d) => fromDayKey(dayKey(addDays(new Date(2026, 10, 1), d))).toLocaleDateString(lang, { weekday: "short" }); // 1 Nov 2026 is a Sunday
  const time = (m) => new Date(2000, 0, 1, Math.floor(m / 60), m % 60).toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" });
  const sig = (d) => (doc.hours?.[d] ?? []).map(([a, b]) => `${a}-${b}`).join(",");
  const parts = [];
  // Monday first, Sunday last, as surgeries list them
  const order = [1, 2, 3, 4, 5, 6, 0];
  let i = 0;
  while (i < order.length) {
    const s = sig(order[i]);
    let j = i;
    while (j + 1 < order.length && sig(order[j + 1]) === s) j++;
    if (s) {
      const days = i === j ? name(order[i]) : `${name(order[i])}–${name(order[j])}`;
      const times = doc.hours[order[i]].map(([a, b]) => `${time(a)} – ${time(b)}`).join(", ");
      parts.push(`${days} ${times}`);
    }
    i = j + 1;
  }
  return parts.length ? parts.join(" · ") : closedLabel;
}

"use client";

// The planner's plans, kept on this device until accounts are on Supabase:
//   events   appointments, check-ups, therapy, health programmes, medicines… each for you
//            or someone in your family, on a day, from a time to a time, with a reminder
//   family   the people who share the account with you ("me" is always first)
//   hidden   whose plans are hidden on the calendar
// Lara adds and removes plans through the same functions (addEvent, removeEvent).

import { useSyncExternalStore } from "react";

const EVENTS_KEY = "oneg:planner-events.v1";
const FAMILY_KEY = "oneg:family.v1";
const HIDDEN_KEY = "oneg:planner-hidden.v1";
const CHANGED = "oneg:planner-changed";

// what a plan can be, with its colour (light and dark): card (the old chip), soft (a card's tint),
// bar (its coloured edge) and ink (its time and marks)
export const KINDS = [
  { key: "appointment", card: "bg-blue-500/12 border-blue-500/30 text-blue-700 dark:text-blue-300", dot: "bg-blue-500",
    soft: "bg-blue-500/10 dark:bg-blue-500/15", bar: "border-blue-500", ink: "text-blue-600 dark:text-blue-400" },
  { key: "checkup", card: "bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-300", dot: "bg-emerald-500",
    soft: "bg-emerald-500/10 dark:bg-emerald-500/15", bar: "border-emerald-500", ink: "text-emerald-600 dark:text-emerald-400" },
  { key: "therapy", card: "bg-violet-500/12 border-violet-500/30 text-violet-700 dark:text-violet-300", dot: "bg-violet-500",
    soft: "bg-violet-500/10 dark:bg-violet-500/15", bar: "border-violet-500", ink: "text-violet-600 dark:text-violet-400" },
  { key: "programme", card: "bg-amber-500/14 border-amber-500/35 text-amber-700 dark:text-amber-300", dot: "bg-amber-500",
    soft: "bg-amber-500/10 dark:bg-amber-500/15", bar: "border-amber-500", ink: "text-amber-600 dark:text-amber-400" },
  { key: "medicine", card: "bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300", dot: "bg-rose-500",
    soft: "bg-rose-500/10 dark:bg-rose-500/15", bar: "border-rose-500", ink: "text-rose-600 dark:text-rose-400" },
  // a video call (Zoom, Google Meet…): it has a link and guests to invite
  { key: "meeting", card: "bg-cyan-500/12 border-cyan-500/30 text-cyan-700 dark:text-cyan-300", dot: "bg-cyan-500",
    soft: "bg-cyan-500/10 dark:bg-cyan-500/15", bar: "border-cyan-500", ink: "text-cyan-600 dark:text-cyan-400" },
  { key: "other", card: "bg-zinc-500/12 border-zinc-500/30 text-zinc-700 dark:text-zinc-300", dot: "bg-zinc-500",
    soft: "bg-zinc-500/10 dark:bg-zinc-500/15", bar: "border-zinc-500", ink: "text-zinc-600 dark:text-zinc-400" },
];
export const kindOf = (key) => KINDS.find((k) => k.key === key) ?? KINDS[0];

// minutes before the start; null = no reminder
export const REMINDERS = [
  ["none", null],
  ["at", 0],
  ["m10", 10],
  ["h1", 60],
  ["d1", 1440],
];

// the family's colours, in turn
export const MEMBER_COLOURS = ["#2064b6", "#e0457b", "#16a34a", "#d97706", "#7c3aed", "#0891b2"];

// ---- dates

export const pad = (n) => String(n).padStart(2, "0");
/** a Date → "YYYY-MM-DD" (local) */
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** "YYYY-MM-DD" → a local Date; today when missing or wrong */
export function fromDayKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key ?? "");
  if (!m) return new Date();
  return new Date(+m[1], +m[2] - 1, +m[3]);
}
export const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const sameDay = (a, b) => dayKey(a) === dayKey(b);
/** the ISO week number (weeks start on Monday; week 1 holds the year's first Thursday) */
export function isoWeek(d) {
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  x.setUTCDate(x.getUTCDate() + 4 - (x.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(x.getUTCFullYear(), 0, 1));
  return Math.ceil(((x - yearStart) / 86400000 + 1) / 7);
}
/** when a plan starts, as a Date */
export const startOf = (ev) => {
  const d = fromDayKey(ev.date);
  d.setHours(ev.startHour, ev.startMin, 0, 0);
  return d;
};
export const endOf = (ev) => {
  const d = fromDayKey(ev.date);
  d.setHours(ev.endHour, ev.endMin, 0, 0);
  return d;
};
/** "9:30" style, in the app's language */
export const timeLabel = (h, m, lang) =>
  new Date(2000, 0, 1, h, m).toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" });

// ---- storage (the same object until it changes, as useSyncExternalStore needs)

const caches = new Map();
function read(key, fallback) {
  let raw = null;
  try {
    raw = window.localStorage.getItem(key);
  } catch {
    // storage blocked
  }
  const hit = caches.get(key);
  if (hit && hit.raw === raw) return hit.value;
  let value = fallback;
  try {
    if (raw) value = JSON.parse(raw);
  } catch {
    // a broken copy: start again
  }
  caches.set(key, { raw, value });
  return value;
}
function write(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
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

const NO_EVENTS = [];
const NO_FAMILY = [];
const NO_HIDDEN = [];
export const readEvents = () => {
  const list = read(EVENTS_KEY, NO_EVENTS);
  return Array.isArray(list) ? list : NO_EVENTS;
};
export const readFamily = () => {
  const list = read(FAMILY_KEY, NO_FAMILY);
  return Array.isArray(list) ? list : NO_FAMILY;
};
const readHidden = () => {
  const list = read(HIDDEN_KEY, NO_HIDDEN);
  return Array.isArray(list) ? list : NO_HIDDEN;
};

export const useEvents = () => useSyncExternalStore(subscribe, readEvents, () => NO_EVENTS);
export const useFamily = () => useSyncExternalStore(subscribe, readFamily, () => NO_FAMILY);
export const useHidden = () => useSyncExternalStore(subscribe, readHidden, () => NO_HIDDEN);

// ---- changes

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

/** add a plan, or replace the one with the same id; returns it */
export function saveEvent(ev) {
  const next = { ...ev, id: ev.id ?? newId() };
  const list = readEvents();
  const at = list.findIndex((e) => e.id === next.id);
  write(EVENTS_KEY, at >= 0 ? list.map((e) => (e.id === next.id ? next : e)) : [...list, next]);
  return next;
}
export const addEvent = (ev) => saveEvent({ ...ev, id: undefined });
export function removeEvent(id) {
  const gone = readEvents().find((e) => e.id === id) ?? null;
  write(EVENTS_KEY, readEvents().filter((e) => e.id !== id));
  return gone;
}

export function addMember(name) {
  const clean = name.trim().slice(0, 40);
  if (!clean) return null;
  const family = readFamily();
  const member = { id: newId(), name: clean, colour: MEMBER_COLOURS[(family.length + 1) % MEMBER_COLOURS.length] };
  write(FAMILY_KEY, [...family, member]);
  return member;
}
export function removeMember(id) {
  write(FAMILY_KEY, readFamily().filter((m) => m.id !== id));
  // their plans become yours rather than vanishing
  write(EVENTS_KEY, readEvents().map((e) => (e.who === id ? { ...e, who: "me" } : e)));
}
export function toggleHidden(id) {
  const hidden = readHidden();
  write(HIDDEN_KEY, hidden.includes(id) ? hidden.filter((h) => h !== id) : [...hidden, id]);
}

/** you first, then the family: [{ id, name, colour }] */
export function people(myName, family) {
  return [{ id: "me", name: myName, colour: MEMBER_COLOURS[0] }, ...family];
}

/** the plans still to come, soonest first */
export function upcoming(events, now = new Date()) {
  return events.filter((e) => endOf(e) >= now).sort((a, b) => startOf(a) - startOf(b));
}

/**
 * The planner for Lara (sent with each question): now and today where you are, who's who, your
 * doctors and their hours ("Mon 09:00-17:00; Sat 08:00-13:00"), and every plan from yesterday on.
 */
export function plannerSnapshot(myName, doctors = []) {
  const family = people(myName, readFamily());
  const since = addDays(new Date(), -1);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const hm = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  return {
    now: new Date().toString(),
    today: dayKey(new Date()),
    people: family.map(({ id, name }) => ({ id, name })),
    doctors: doctors.map((d) => ({
      id: d.id,
      name: d.name,
      specialty: d.specialty,
      place: d.place,
      hours: [1, 2, 3, 4, 5, 6, 0]
        .filter((day) => d.hours?.[day]?.length)
        .map((day) => `${days[day]} ${d.hours[day].map(([a, b]) => `${hm(a)}-${hm(b)}`).join(",")}`)
        .join("; "),
    })),
    plans: readEvents()
      .filter((e) => endOf(e) >= since)
      .sort((a, b) => startOf(a) - startOf(b))
      .slice(0, 100)
      .map(({ id, title, kind, who, date, startHour, startMin, endHour, endMin, place, note, link, doctorId }) => ({
        id,
        title,
        kind,
        who,
        date,
        start: `${pad(startHour)}:${pad(startMin)}`,
        end: `${pad(endHour)}:${pad(endMin)}`,
        place: place || undefined,
        note: note || undefined,
        link: link || undefined,
        doctor_id: doctorId || undefined,
      })),
  };
}

/** what Lara did to the planner (from her reply's stream): add, change or remove a plan */
export function applyPlanOp(op) {
  if (op.op === "add" && op.plan?.id) saveEvent(op.plan);
  else if (op.op === "change" && op.plan?.id) {
    const existing = readEvents().find((e) => e.id === op.plan.id);
    if (existing) saveEvent({ ...existing, ...op.plan });
  } else if (op.op === "remove" && op.id) removeEvent(op.id);
}

// ---- reminders
// A plan's reminder goes off once: at its start less its reminder, until the plan ends. What has
// gone off is kept by the plan and its time (so a plan moved to another time reminds again),
// with the day it went off: { "id@2026-11-26T09:00": "2026-11-26" }.

const FIRED_KEY = "oneg:planner-fired.v1";
const NO_FIRED = {};
export const reminderSig = (ev) => `${ev.id}@${ev.date}T${pad(ev.startHour)}:${pad(ev.startMin)}`;
export const readFired = () => {
  const map = read(FIRED_KEY, NO_FIRED);
  return map && typeof map === "object" && !Array.isArray(map) ? map : NO_FIRED;
};
export const useFired = () => useSyncExternalStore(subscribe, readFired, () => NO_FIRED);

/** the plans whose reminder is due now and hasn't gone off */
export function dueReminders(events, now = new Date()) {
  const fired = readFired();
  return events.filter((ev) => {
    if (typeof ev.remind !== "number") return false;
    const at = startOf(ev).getTime() - ev.remind * 60000;
    return at <= now.getTime() && endOf(ev) > now && !fired[reminderSig(ev)];
  });
}
/** note them as gone off today (and forget ones older than a fortnight) */
export function markFired(events, now = new Date()) {
  const today = dayKey(now);
  const old = dayKey(addDays(now, -14));
  const next = Object.fromEntries(Object.entries(readFired()).filter(([, day]) => day >= old));
  for (const ev of events) next[reminderSig(ev)] = today;
  write(FIRED_KEY, next);
}
/** the plans whose reminder has gone off, with the day it did: [{ ev, day }] */
export function firedReminders(events, fired) {
  return events.filter((ev) => fired[reminderSig(ev)]).map((ev) => ({ ev, day: fired[reminderSig(ev)] }));
}

// ---- meetings

/** which video service a link is for */
export function meetingService(link) {
  if (/zoom\.us\//i.test(link ?? "")) return "zoom";
  if (/meet\.google\.com\//i.test(link ?? "")) return "meet";
  if (/teams\.microsoft\.com\//i.test(link ?? "")) return "teams";
  return link ? "link" : null;
}
export const isEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s ?? "");
export const isLink = (s) => /^https:\/\/[^\s]+$/i.test(s ?? "");

/** a "mailto:" that invites the guests: the title, when, where and the link */
export function inviteMail(ev, lang, from) {
  const when = `${fromDayKey(ev.date).toLocaleDateString(lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, ${timeLabel(ev.startHour, ev.startMin, lang)} – ${timeLabel(ev.endHour, ev.endMin, lang)}`;
  const lines = [ev.title, when, ev.link, ev.place, ev.note].filter(Boolean);
  if (from) lines.push("", `— ${from}`);
  const to = (ev.guests ?? []).map(encodeURIComponent).join(",");
  return `mailto:${to}?subject=${encodeURIComponent(ev.title)}&body=${encodeURIComponent(lines.join("\n"))}`;
}

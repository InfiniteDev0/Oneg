"use client";

// A doctor's weekly hours, edited with beUI's Availability Scheduler: each day on or off, one or
// more time ranges, a copy menu to clone a day's hours to others. In the app's language (weekday
// names and times through LocaleProvider, the words from the dictionary).
// Oneg keeps hours as { 1: [[540, 1020]] } (weekday 0 Sunday … 6 Saturday, minutes after
// midnight); the scheduler's week is { mon: { enabled, ranges: [{ id, start: "09:00", end }] } }.

import { useMemo } from "react";
import { AvailabilityScheduler } from "@/components/motion/availability-scheduler";
import { LocaleProvider } from "@/lib/i18n";

const KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const minutes = (v) => {
  const [h, m] = v.split(":").map(Number);
  return h * 60 + m;
};

/** Oneg's hours → the scheduler's week (a day off keeps 9 to 5 ready for when it's switched on) */
export function toWeek(hours = {}) {
  const week = {};
  KEYS.forEach((key, day) => {
    const list = hours[day] ?? [];
    week[key] = list.length
      ? { enabled: true, ranges: list.map(([a, b], i) => ({ id: `${key}-${i}`, start: hhmm(a), end: hhmm(b) })) }
      : { enabled: false, ranges: [{ id: `${key}-0`, start: "09:00", end: "17:00" }] };
  });
  return week;
}

/** the scheduler's week → Oneg's hours (days off left out) */
export function fromWeek(week) {
  const hours = {};
  KEYS.forEach((key, day) => {
    const d = week[key];
    if (d?.enabled && d.ranges.length) hours[day] = d.ranges.map((r) => [minutes(r.start), minutes(r.end)]).sort((x, y) => x[0] - y[0]);
  });
  return hours;
}

export function DoctorHours({ hours, onChange, lang, labels, className }) {
  const week = useMemo(() => toWeek(hours), [hours]);
  return (
    <LocaleProvider locale={lang}>
      <AvailabilityScheduler value={week} onChange={(next) => onChange(fromWeek(next))} labels={labels} className={className} />
    </LocaleProvider>
  );
}

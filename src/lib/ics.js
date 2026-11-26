"use client";

// Plans as a calendar file (.ics, RFC 5545) that Google Calendar, Apple Calendar and Outlook
// open: each plan an event at its local time, with its place or meeting link, its note, whose
// it is, and its reminder as an alarm. Also a one-plan "Add to Google Calendar" link.

import { endOf, kindOf, startOf } from "./planner";

const pad = (n) => String(n).padStart(2, "0");
// floating local time (no Z): the plan happens at that time wherever the calendar is
const stamp = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const utcStamp = (d) =>
  `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
// text values escape \ ; , and new lines
const text = (s) => String(s ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
// lines longer than 75 octets fold onto the next with a space
function fold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out = [];
  let chunk = "";
  let size = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) {
      out.push(chunk);
      chunk = "";
      size = 0;
    }
    chunk += ch;
    size += n;
  }
  out.push(chunk);
  return out.join("\r\n ");
}

export function toIcs(events, people, calendarName) {
  const now = utcStamp(new Date());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Oneg//Planner//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${text(calendarName)}`];
  for (const ev of events) {
    const who = people.find((p) => p.id === ev.who);
    const description = [ev.note, ev.link, who && ev.who !== "me" ? `For: ${who.name}` : ""].filter(Boolean).join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${ev.id}@oneg.health`,
      `DTSTAMP:${now}`,
      `DTSTART:${stamp(startOf(ev))}`,
      `DTEND:${stamp(endOf(ev))}`,
      `SUMMARY:${text(ev.title)}`,
      `CATEGORIES:${text(kindOf(ev.kind).key)}`
    );
    if (description) lines.push(`DESCRIPTION:${text(description)}`);
    if (ev.place || ev.link) lines.push(`LOCATION:${text(ev.place || ev.link)}`);
    if (ev.link) lines.push(`URL:${ev.link}`);
    for (const g of ev.guests ?? []) lines.push(`ATTENDEE;RSVP=TRUE:mailto:${g}`);
    if (typeof ev.remind === "number") {
      lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(ev.title)}`, `TRIGGER:-PT${ev.remind}M`, "END:VALARM");
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** save the plans as oneg-planner.ics */
export function downloadCalendar(events, people, calendarName) {
  const blob = new Blob([toIcs(events, people, calendarName)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "oneg-planner.ics";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** one plan straight into Google Calendar (it opens with the plan filled in, to save there) */
export function googleCalendarLink(ev) {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: ev.title,
    dates: `${stamp(startOf(ev))}/${stamp(endOf(ev))}`,
    details: [ev.note, ev.link].filter(Boolean).join("\n"),
    location: ev.place || ev.link || "",
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

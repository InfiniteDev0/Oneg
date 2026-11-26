// Kenya's public holidays for a year, for the planner's "Holidays in Kenya" calendar.
// The fixed ones (Public Holidays Act) and Easter's two, which are worked out each year.
// Not here: Idd-ul-Fitr and Idd-ul-Adha (set by the moon's sighting and gazetted each year),
// one-off holidays the government declares, and the Monday after a holiday on a Sunday.

const pad = (n) => String(n).padStart(2, "0");
const key = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;

// Easter Sunday (the anonymous Gregorian algorithm) → [month, day]
function easter(y) {
  const a = y % 19;
  const b = Math.floor(y / 100);
  const c = y % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

/** [{ date: "YYYY-MM-DD", key }] for the year; the names are in the dictionary (planner.holidays) */
export function kenyaHolidays(y) {
  const [em, ed] = easter(y);
  const friday = new Date(y, em - 1, ed - 2);
  const monday = new Date(y, em - 1, ed + 1);
  const at = (d) => key(d.getFullYear(), d.getMonth() + 1, d.getDate());
  return [
    { date: key(y, 1, 1), key: "newYear" },
    { date: at(friday), key: "goodFriday" },
    { date: at(monday), key: "easterMonday" },
    { date: key(y, 5, 1), key: "labour" },
    { date: key(y, 6, 1), key: "madaraka" },
    { date: key(y, 10, 10), key: "mazingira" },
    { date: key(y, 10, 20), key: "mashujaa" },
    { date: key(y, 12, 12), key: "jamhuri" },
    { date: key(y, 12, 25), key: "christmas" },
    { date: key(y, 12, 26), key: "boxing" },
  ];
}

/** the holidays on the given days: a map "YYYY-MM-DD" → key */
export function holidaysFor(days) {
  const years = new Set(days.map((d) => d.getFullYear()));
  const map = new Map();
  for (const y of years) for (const h of kenyaHolidays(y)) map.set(h.date, h.key);
  return map;
}

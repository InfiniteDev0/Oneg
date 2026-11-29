"use client";

// The planner's calendars, framed and ruled like the clean appointments board the user showed:
//   TimeGrid   Day, N days and Week: the days in a header row (today in red, its column lit), the
//              hours down the start, every hour ruled; plans as soft cards with a coloured bottom
//              edge: the time in the kind's colour, the name, the kind (and place), then the doctor
//              or the person; a check once done; now as a red line with the time in a pill
//   MonthGrid  the month in weeks, each day's number at its top end (today in a red badge, its
//              cell lit), up to 3 plans as chips with a coloured edge, then "+N more"
// Hovering an empty hour (or day) shows a +; clicking it adds a plan there; clicking a plan opens it.

import { useEffect, useRef } from "react";
import { CircleCheck, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { initialsOf } from "@/lib/account";
import { addDays, dayKey, endOf, isoWeek, kindOf, sameDay, timeLabel } from "@/lib/planner";

export const ROW = 92; // px per hour
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const isToday = (d) => sameDay(d, new Date());

// plans that overlap share the column: each gets a lane and the number of lanes it shares
function lanes(events) {
  const sorted = [...events].sort((a, b) => a.startHour * 60 + a.startMin - (b.startHour * 60 + b.startMin));
  const placed = [];
  let group = [];
  let groupEnd = -1;
  const close = () => {
    const width = Math.max(...group.map((g) => g.lane)) + 1;
    group.forEach((g) => placed.push({ ...g, lanes: width }));
    group = [];
  };
  for (const ev of sorted) {
    const start = ev.startHour * 60 + ev.startMin;
    const end = Math.max(ev.endHour * 60 + ev.endMin, start + 20);
    if (group.length && start >= groupEnd) close();
    const taken = new Set(group.filter((g) => g.end > start).map((g) => g.lane));
    let lane = 0;
    while (taken.has(lane)) lane++;
    group.push({ ev, lane, end });
    groupEnd = Math.max(groupEnd, end);
  }
  if (group.length) close();
  return placed;
}

// the time zone, as "GMT+3"
function zoneLabel() {
  const off = -new Date().getTimezoneOffset();
  const h = Math.trunc(off / 60);
  const m = Math.abs(off % 60);
  return `GMT${off >= 0 ? "+" : "-"}${Math.abs(h)}${m ? `:${String(m).padStart(2, "0")}` : ""}`;
}

// now: a faint red line across the other days; over today, solid, with the time in a red pill
function NowLine({ minutes }) {
  return <div className="pointer-events-none absolute inset-x-0 z-20 border-t border-red-500/30" style={{ top: (minutes / 60) * ROW }} />;
}
function NowToday({ minutes, label }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 z-20 flex items-center justify-center" style={{ top: (minutes / 60) * ROW }}>
      <span className="absolute inset-x-0 h-px bg-red-500" />
      <span className="relative -translate-y-0 rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white tabular-nums shadow-sm">{label}</span>
    </div>
  );
}

/** who or what a plan is with: the doctor, or (not yours) the person */
function faceOf(ev, doctors, who) {
  const doc = ev.doctorId ? doctors.find((d) => d.id === ev.doctorId) : null;
  if (doc) return { name: doc.name, colour: null, photo: doc.photo };
  if (who && ev.who !== "me") return { name: who.name, colour: who.colour };
  return null;
}

function EventCard({ ev, lane, lanes: count, who, doctors, kinds, lang, onOpen }) {
  const start = ev.startHour + ev.startMin / 60;
  const end = ev.endHour + ev.endMin / 60;
  const height = Math.max((end - start) * ROW, 26);
  const width = 100 / count;
  const kind = kindOf(ev.kind);
  const done = endOf(ev) < new Date();
  const face = faceOf(ev, doctors, who);
  const sub = [kinds?.[ev.kind], ev.place].filter(Boolean).join(" · ");
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(ev);
      }}
      style={{ top: start * ROW + 3, height: height - 6, insetInlineStart: `calc(${lane * width}% + 5px)`, width: `calc(${width}% - 10px)` }}
      className={cn(
        "absolute z-10 flex cursor-pointer flex-col gap-0.5 overflow-hidden rounded-lg border-b-[3px] px-2.5 py-1.5 text-start transition-[filter,transform] hover:brightness-[1.04] active:scale-[0.99]",
        kind.soft,
        kind.bar,
        done && "opacity-75"
      )}
    >
      <span className="flex min-w-0 items-center justify-between gap-1">
        <span className={cn("truncate text-[11px] font-semibold tabular-nums", kind.ink)}>
          {timeLabel(ev.startHour, ev.startMin, lang)}
          {height > 40 && ` – ${timeLabel(ev.endHour, ev.endMin, lang)}`}
        </span>
        {done && <CircleCheck className={cn("size-3.5 shrink-0", kind.ink)} />}
      </span>
      {height > 40 && <span className="truncate text-[13px] leading-tight font-semibold text-foreground">{ev.title}</span>}
      {height > 62 && sub && <span className="truncate text-[11px] text-muted-foreground">{sub}</span>}
      {height > 84 && face && (
        <span className="mt-auto flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-foreground/80">
          {face.photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- a data: URL kept in the browser
            <img src={face.photo} alt="" className="size-5 shrink-0 rounded-full object-cover" />
          ) : (
            <span
              className={cn("grid size-5 shrink-0 place-items-center rounded-full text-[8px] font-bold", face.colour ? "text-white" : "bg-foreground/10")}
              style={face.colour ? { background: face.colour } : undefined}
            >
              {initialsOf(face.name)}
            </span>
          )}
          <span className="truncate">{face.name}</span>
        </span>
      )}
    </button>
  );
}

// a holiday, as a green all-day chip
function Holiday({ name }) {
  return (
    <span className="flex min-w-0 items-center rounded-md border-s-[3px] border-emerald-500 bg-emerald-500/12 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
      <span className="truncate">{name}</span>
    </span>
  );
}

export function TimeGrid({ days, events, people, doctors = [], kinds, lang, nowMinutes, allDay, holidays, week, onAdd, onOpen }) {
  const scrollRef = useRef(null);
  // open at about now (or 8 in the morning), once
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const minutes = days.some(isToday) ? nowMinutes : 8 * 60;
    el.scrollTop = Math.max(0, (minutes / 60) * ROW - 120);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const whoOf = (id) => people.find((p) => p.id === id);
  const showsToday = days.some(isToday);
  const nowLabel = timeLabel(Math.floor(nowMinutes / 60), nowMinutes % 60, lang);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border">
      {/* the days in a row ("Sun 22"; today in red, its cell lit), the time zone in the corner */}
      <div className="flex shrink-0 border-b border-border">
        <div className="flex w-20 shrink-0 flex-col items-center justify-center py-2 text-[10px] font-medium text-muted-foreground select-none">
          {week && <span className="text-foreground/70">{week}</span>}
          {zoneLabel()}
        </div>
        {days.map((day) => (
          <div
            key={dayKey(day)}
            className={cn(
              "flex flex-1 items-center justify-center gap-2 border-s border-border py-2 select-none",
              isToday(day) && "bg-foreground/[0.04]"
            )}
          >
            {/* "Tue" and a big 17 in a circle: red for today, filled in Day view so the day is plain */}
            <span className={cn("text-[13px] font-medium", isToday(day) ? "text-red-500" : "text-muted-foreground")}>{day.toLocaleDateString(lang, { weekday: "short" })}</span>
            <span
              className={cn(
                "grid size-9 place-items-center rounded-full text-lg font-semibold tabular-nums",
                isToday(day) ? "bg-red-500 text-white" : days.length === 1 ? "bg-foreground text-background" : "text-foreground"
              )}
            >
              {day.getDate()}
            </span>
          </div>
        ))}
      </div>

      {/* All-day */}
      <div className="flex shrink-0 border-b border-border">
        <div className="flex w-20 shrink-0 items-center justify-center text-[10px] font-medium text-muted-foreground select-none">{allDay}</div>
        {days.map((day) => (
          <div key={dayKey(day)} className={cn("flex min-h-8 min-w-0 flex-1 flex-col gap-0.5 border-s border-border p-1", isToday(day) && "bg-foreground/[0.025]")}>
            {holidays.get(dayKey(day)) && <Holiday name={holidays.get(dayKey(day))} />}
          </div>
        ))}
      </div>

      {/* the hours, every one ruled */}
      <div ref={scrollRef} className="scrollbar-pill min-h-0 flex-1 overflow-y-auto">
        <div className="relative flex">
          <div className="w-20 shrink-0 select-none">
            {HOURS.map((h) => (
              <div
                key={h}
                className={cn(
                  "flex items-start justify-center border-b border-border pt-2.5 text-[11px] font-medium whitespace-nowrap tabular-nums",
                  showsToday && Math.floor(nowMinutes / 60) === h ? "text-red-500" : "text-muted-foreground"
                )}
                style={{ height: ROW }}
              >
                {new Date(2000, 0, 1, h).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}
              </div>
            ))}
          </div>

          {days.map((day) => {
            const key = dayKey(day);
            const mine = events.filter((ev) => ev.date === key);
            return (
              <div key={key} className={cn("relative min-w-0 flex-1 border-s border-border", isToday(day) && "bg-foreground/[0.025]")}>
                {HOURS.map((h) => (
                  <div
                    key={h}
                    role="button"
                    tabIndex={-1}
                    aria-label={`${day.toLocaleDateString(lang)} ${h}:00`}
                    onClick={() => onAdd(day, h)}
                    style={{ height: ROW }}
                    className="group/slot cursor-pointer border-b border-border p-2 transition-colors hover:bg-foreground/[0.025]"
                  >
                    {/* a + on an empty hour, to add a plan there */}
                    <Plus className="size-4 text-red-500 opacity-0 transition-opacity group-hover/slot:opacity-100" />
                  </div>
                ))}
                {showsToday && (isToday(day) ? <NowToday minutes={nowMinutes} label={nowLabel} /> : <NowLine minutes={nowMinutes} />)}
                {lanes(mine).map(({ ev, lane, lanes: count }) => (
                  <EventCard key={ev.id} ev={ev} lane={lane} lanes={count} who={whoOf(ev.who)} doctors={doctors} kinds={kinds} lang={lang} onOpen={onOpen} />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// the month: the weekdays along the top, each day's number at its top end ("November 1" on a
// month's first), today's in a red badge with its cell lit, holidays as green chips, then up to
// 3 plans and "+N more" (which, like the day's number, opens that day). Weekends can be left out;
// week numbers can run down the start.
export function MonthGrid({ anchor, events, people, lang, more, holidays, weekends, weekNumbers, onDay, onAdd, onOpen }) {
  const y = anchor.getFullYear();
  const m = anchor.getMonth();
  // from the Sunday on or before the 1st, whole weeks to the end of the month
  const first = new Date(y, m, 1);
  const start = addDays(first, -first.getDay());
  const last = new Date(y, m + 1, 0);
  const count = Math.ceil((first.getDay() + last.getDate()) / 7);
  const weeks = Array.from({ length: count }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)).filter((d) => weekends || (d.getDay() !== 0 && d.getDay() !== 6))
  );
  const cols = weekends ? 7 : 5;
  const template = `${weekNumbers ? "2.5rem " : ""}repeat(${cols}, minmax(0, 1fr))`;
  const whoOf = (id) => people.find((p) => p.id === id);
  const now = new Date();

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border">
      <div className="grid shrink-0 border-b border-border" style={{ gridTemplateColumns: template }}>
        {weekNumbers && <span />}
        {weeks[0].map((d, i) => (
          <div
            key={d.getDay()}
            className={cn(
              "py-3 text-center text-[13px] select-none",
              (i > 0 || weekNumbers) && "border-s border-border",
              d.getDay() === now.getDay() ? "font-semibold text-red-500" : "text-muted-foreground"
            )}
          >
            {d.toLocaleDateString(lang, { weekday: "short" })}
          </div>
        ))}
      </div>
      <div className="scrollbar-pill grid min-h-0 flex-1 overflow-y-auto" style={{ gridTemplateColumns: template, gridAutoRows: "minmax(7.5rem, 1fr)" }}>
        {weeks.map((week) => [
          weekNumbers && (
            <span key={`w${dayKey(week[0])}`} className="border-b border-border pt-2 text-center text-[11px] font-medium text-muted-foreground select-none">
              {isoWeek(addDays(week[0], 1))}
            </span>
          ),
          ...week.map((d, i) => {
            const key = dayKey(d);
            const outside = d.getMonth() !== m;
            const holiday = holidays.get(key);
            const mine = events
              .filter((ev) => ev.date === key)
              .sort((a, b) => a.startHour * 60 + a.startMin - (b.startHour * 60 + b.startMin));
            const shownCount = holiday ? 2 : 3;
            return (
              <div
                key={key}
                onClick={() => onAdd(d, 9)}
                className={cn(
                  "group/day flex min-w-0 cursor-pointer flex-col gap-1 border-b border-border p-1.5 transition-colors hover:bg-foreground/[0.025]",
                  (i > 0 || weekNumbers) && "border-s",
                  isToday(d) && "bg-foreground/[0.035]",
                  outside && "bg-foreground/[0.015]"
                )}
              >
                <span className="flex items-center justify-between px-1 select-none">
                  {/* a + on hover, to add a plan that day */}
                  <Plus className="size-3.5 text-red-500 opacity-0 transition-opacity group-hover/day:opacity-100" />
                  {/* the day's number opens that day, its plans as cards */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDay?.(d);
                    }}
                    className={cn("cursor-pointer rounded-full text-[13px] tabular-nums transition-colors hover:text-foreground hover:underline underline-offset-2", outside ? "text-muted-foreground/45" : "text-foreground/85")}
                  >
                    {isToday(d) ? (
                      <span className="grid h-6 min-w-6 place-items-center rounded-full bg-red-500 px-1.5 font-semibold text-white">{d.getDate()}</span>
                    ) : d.getDate() === 1 ? (
                      <span className={cn("font-semibold", outside ? "" : "text-foreground")}>{d.toLocaleDateString(lang, { month: "long", day: "numeric" })}</span>
                    ) : (
                      d.getDate()
                    )}
                  </button>
                </span>
                {holiday && <Holiday name={holiday} />}
                {mine.slice(0, shownCount).map((ev) => {
                  const kind = kindOf(ev.kind);
                  const who = whoOf(ev.who);
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(ev);
                      }}
                      className={cn("flex min-w-0 cursor-pointer items-center gap-1.5 rounded-md border-s-[3px] px-1.5 py-1 text-start text-[11px] transition-[filter] hover:brightness-[1.04]", kind.soft, kind.bar, endOf(ev) < now && "opacity-70")}
                    >
                      <span className={cn("shrink-0 font-semibold tabular-nums", kind.ink)}>{timeLabel(ev.startHour, ev.startMin, lang)}</span>
                      <span className="truncate font-medium text-foreground">{ev.title}</span>
                      {ev.who !== "me" && who && <span className="ms-auto size-1.5 shrink-0 rounded-full" style={{ backgroundColor: who.colour }} />}
                    </button>
                  );
                })}
                {mine.length > shownCount && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDay?.(d);
                    }}
                    className="cursor-pointer self-start rounded px-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    {more.replace("{n}", mine.length - shownCount)}
                  </button>
                )}
              </div>
            );
          }),
        ])}
      </div>
    </div>
  );
}

"use client";

// The planner's calendars, as Lenzro's (apps/web …/calendar/page.tsx), in Oneg's colours:
//   TimeGrid   Day, 4 days and Week: the hours down the left, a column a day, the plans as
//              cards over their hours (side by side when they overlap), a dotted line at now
//   MonthGrid  the month in weeks, up to 3 plans a day then "+N more"
// Clicking an empty hour (or day) adds a plan there; clicking a plan opens it.

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { addDays, dayKey, isoWeek, kindOf, sameDay, timeLabel } from "@/lib/planner";

export const ROW = 56; // px per hour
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

// now: a faint red line across the days, solid over today, with the time in a red pill
function NowLine({ minutes }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 z-20 border-t border-red-500/35" style={{ top: (minutes / 60) * ROW }} />
  );
}
function NowToday({ minutes }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 z-20 flex items-center" style={{ top: (minutes / 60) * ROW - 1 }}>
      <span className="h-3 w-0.5 rounded-full bg-red-500" />
      <span className="h-0.5 flex-1 bg-red-500" />
    </div>
  );
}

function EventCard({ ev, lane, lanes: count, who, lang, onOpen }) {
  const start = ev.startHour + ev.startMin / 60;
  const end = ev.endHour + ev.endMin / 60;
  const height = Math.max((end - start) * ROW, 22);
  const width = 100 / count;
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(ev);
      }}
      style={{ top: start * ROW + 1, height: height - 2, insetInlineStart: `calc(${lane * width}% + 2px)`, width: `calc(${width}% - 4px)` }}
      className={cn(
        "absolute z-10 flex cursor-pointer flex-col overflow-hidden rounded-md border px-2 py-1 text-start transition-[filter] hover:brightness-110",
        kindOf(ev.kind).card
      )}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        {/* whose it is, when it isn't yours */}
        {who && ev.who !== "me" && <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: who.colour }} />}
        <span className="truncate text-xs font-semibold leading-tight">{ev.title}</span>
      </span>
      {height > 34 && (
        <span className="truncate text-[11px] opacity-75">
          {timeLabel(ev.startHour, ev.startMin, lang)}
          {ev.place ? ` · ${ev.place}` : ""}
        </span>
      )}
    </button>
  );
}

// a holiday, as a green all-day chip
function Holiday({ name }) {
  return (
    <span className="flex min-w-0 items-center rounded border-s-[3px] border-emerald-500 bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
      <span className="truncate">{name}</span>
    </span>
  );
}

export function TimeGrid({ days, events, people, lang, nowMinutes, allDay, holidays, week, onAdd, onOpen }) {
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
  const nowLabel = new Date(2000, 0, 1, Math.floor(nowMinutes / 60), nowMinutes % 60).toLocaleTimeString(lang, { hour: "numeric", minute: "2-digit" });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* the days along the top ("Sun 22", today's number in red), the time zone in the corner */}
      <div className="flex shrink-0">
        <div className="flex w-16 shrink-0 flex-col items-end justify-end pe-2 pb-1.5 text-[10px] font-medium text-muted-foreground select-none">
          {week && <span className="text-foreground/70">{week}</span>}
          {zoneLabel()}
        </div>
        {days.map((day) => (
          <div key={dayKey(day)} className="flex flex-1 items-center justify-center gap-1.5 py-2.5 text-sm select-none">
            <span className={cn(isToday(day) ? "font-semibold text-foreground" : "text-muted-foreground")}>{day.toLocaleDateString(lang, { weekday: "short" })}</span>
            <span
              className={cn(
                "tabular-nums",
                isToday(day) ? "rounded-md bg-red-500 px-1.5 py-0.5 font-semibold text-white" : "text-muted-foreground"
              )}
            >
              {day.getDate()}
            </span>
          </div>
        ))}
      </div>

      {/* All-day */}
      <div className="flex shrink-0 border-b border-border">
        <div className="flex w-16 shrink-0 items-center justify-end pe-2 text-[10px] font-medium text-muted-foreground select-none">{allDay}</div>
        {days.map((day) => (
          <div key={dayKey(day)} className="flex min-h-7 min-w-0 flex-1 flex-col gap-0.5 border-s border-border/70 p-0.5">
            {holidays.get(dayKey(day)) && <Holiday name={holidays.get(dayKey(day))} />}
          </div>
        ))}
      </div>

      {/* the hours */}
      <div ref={scrollRef} className="scrollbar-pill min-h-0 flex-1 overflow-y-auto">
        <div className="relative flex">
          <div className="relative w-16 shrink-0 select-none">
            {HOURS.map((h) => (
              <div key={h} className="relative" style={{ height: ROW }}>
                {h > 0 && (
                  <span className="absolute -top-2 end-2 text-[10px] font-medium whitespace-nowrap text-muted-foreground">
                    {new Date(2000, 0, 1, h).toLocaleTimeString(lang, { hour: "numeric" })}
                  </span>
                )}
              </div>
            ))}
            {/* now, in a red pill beside the hours */}
            {showsToday && (
              <span
                className="absolute end-1 z-30 -translate-y-1/2 rounded-md bg-red-500 px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap text-white tabular-nums"
                style={{ top: (nowMinutes / 60) * ROW }}
              >
                {nowLabel}
              </span>
            )}
          </div>

          {days.map((day) => {
            const key = dayKey(day);
            const mine = events.filter((ev) => ev.date === key);
            return (
              <div key={key} className="relative flex-1 border-s border-border/70">
                {HOURS.map((h) => (
                  <div
                    key={h}
                    role="button"
                    tabIndex={-1}
                    aria-label={`${day.toLocaleDateString(lang)} ${h}:00`}
                    onClick={() => onAdd(day, h)}
                    style={{ height: ROW }}
                    className="cursor-pointer border-b border-border/50 transition-colors hover:bg-foreground/[0.03]"
                  />
                ))}
                {showsToday && (isToday(day) ? <NowToday minutes={nowMinutes} /> : <NowLine minutes={nowMinutes} />)}
                {lanes(mine).map(({ ev, lane, lanes: count }) => (
                  <EventCard key={ev.id} ev={ev} lane={lane} lanes={count} who={whoOf(ev.who)} lang={lang} onOpen={onOpen} />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}


// the month, as Notion Calendar's: the weekdays plain along the top, each day's number at its
// top end ("November 1" on a month's first), today's in red, holidays as green chips, then up to
// 3 plans and "+N more". Weekends can be left out; week numbers can run down the start.
export function MonthGrid({ anchor, events, people, lang, more, holidays, weekends, weekNumbers, onAdd, onOpen }) {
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid shrink-0 border-b border-border" style={{ gridTemplateColumns: template }}>
        {weekNumbers && <span />}
        {weeks[0].map((d) => (
          <div key={d.getDay()} className={cn("py-2 text-center text-[13px] select-none", isToday(d) || d.getDay() === new Date().getDay() ? "font-semibold text-foreground" : "text-muted-foreground")}>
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
                className={cn("flex min-w-0 cursor-pointer flex-col gap-1 border-b border-border p-1.5 transition-colors hover:bg-foreground/[0.03]", (i > 0 || weekNumbers) && "border-s")}
              >
                <span className={cn("self-end px-1 text-[13px] tabular-nums select-none", outside ? "text-muted-foreground/45" : "text-foreground/85")}>
                  {d.getDate() === 1 && !isToday(d) ? (
                    <span className={cn("font-semibold", outside ? "" : "text-foreground")}>{d.toLocaleDateString(lang, { month: "long", day: "numeric" })}</span>
                  ) : isToday(d) ? (
                    <span className="rounded-md bg-red-500 px-1.5 py-0.5 font-semibold text-white">{d.getDate()}</span>
                  ) : (
                    d.getDate()
                  )}
                </span>
                {holiday && <Holiday name={holiday} />}
                {mine.slice(0, shownCount).map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpen(ev);
                    }}
                    className={cn("flex min-w-0 cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-start text-[11px] font-medium", kindOf(ev.kind).card)}
                  >
                    {ev.who !== "me" && whoOf(ev.who) && <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: whoOf(ev.who).colour }} />}
                    <span className="shrink-0 tabular-nums opacity-70">{timeLabel(ev.startHour, ev.startMin, lang)}</span>
                    <span className="truncate">{ev.title}</span>
                  </button>
                ))}
                {mine.length > shownCount && <span className="px-1 text-[11px] text-muted-foreground">{more.replace("{n}", mine.length - shownCount)}</span>}
              </div>
            );
          }),
        ])}
      </div>
    </div>
  );
}

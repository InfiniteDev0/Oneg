"use client";

// The small month at the top of the planner's left side: ˄ ˅ to move a month, the weekdays, six
// weeks of days (the other months' days dimmed), the week being looked at shaded, today in red,
// the day picked (in Day and Week) filled so it's clear which day the calendar is on.
// A dot under a day that has plans. Picking a day moves the calendar there.

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { addDays, dayKey, sameDay } from "@/lib/planner";

const ARROW = "grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground";

export function MonthPicker({ value, view, lang, busy, labels, onPick }) {
  // the month shown; it follows the calendar when that moves to another month
  const [shown, setShown] = useState(() => new Date(value.getFullYear(), value.getMonth(), 1));
  const [last, setLast] = useState(dayKey(value));
  if (dayKey(value) !== last) {
    setLast(dayKey(value));
    setShown(new Date(value.getFullYear(), value.getMonth(), 1));
  }

  const start = addDays(shown, -shown.getDay());
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const weekOf = (d) => dayKey(addDays(d, -d.getDay()));
  // Week and N days shade the week; Day shows just the day; Month neither
  const lookingAt = view === "week" || view === "days" ? weekOf(value) : null;
  const marksDay = view !== "month";
  const today = new Date();

  return (
    <div className="flex flex-col gap-1 px-2">
      <div className="flex items-center justify-between ps-1">
        <span className="text-[13px] font-semibold">{shown.toLocaleDateString(lang, { month: "long", year: "numeric" })}</span>
        <span className="flex">
          <button type="button" onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() - 1, 1))} aria-label={labels.prevMonth} className={ARROW}>
            <ChevronUp className="size-4" />
          </button>
          <button type="button" onClick={() => setShown(new Date(shown.getFullYear(), shown.getMonth() + 1, 1))} aria-label={labels.nextMonth} className={ARROW}>
            <ChevronDown className="size-4" />
          </button>
        </span>
      </div>
      <div className="grid grid-cols-7 text-center">
        {days.slice(0, 7).map((d) => (
          <span key={d.getDay()} className="py-1.5 text-[11px] font-medium text-muted-foreground">
            {d.toLocaleDateString(lang, { weekday: "short" })}
          </span>
        ))}
      </div>
      {/* six weeks; the one being looked at shaded as a band */}
      <div className="flex flex-col gap-0.5">
        {Array.from({ length: 6 }, (_, w) => days.slice(w * 7, w * 7 + 7)).map((week) => (
          <div key={dayKey(week[0])} className={cn("grid grid-cols-7 rounded-md", weekOf(week[0]) === lookingAt && "bg-foreground/[0.06]")}>
            {week.map((d) => {
              const outside = d.getMonth() !== shown.getMonth();
              const isToday = sameDay(d, today);
              const picked = marksDay && sameDay(d, value);
              return (
                <button
                  key={dayKey(d)}
                  type="button"
                  onClick={() => onPick(d)}
                  aria-label={d.toLocaleDateString(lang, { dateStyle: "full" })}
                  aria-current={picked ? "date" : undefined}
                  aria-pressed={picked}
                  className="relative grid h-8 cursor-pointer place-items-center"
                >
                  <span
                    className={cn(
                      "grid size-7 place-items-center rounded-md text-[13px] tabular-nums transition-colors",
                      isToday ? cn("bg-red-500 font-semibold text-white", picked && "ring-2 ring-red-500/35 ring-offset-1 ring-offset-background")
                        : picked ? "bg-foreground font-semibold text-background"
                        : cn("hover:bg-foreground/[0.08]", outside ? "text-muted-foreground/50" : "font-medium")
                    )}
                  >
                    {d.getDate()}
                  </span>
                  {busy.has(dayKey(d)) && !isToday && !picked && <span className="absolute bottom-0.5 size-1 rounded-full bg-muted-foreground/70" />}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

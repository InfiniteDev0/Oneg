"use client";

// Barista's DateField (components/admin/DateField.tsx), ported to JS for Oneg: a day, picked from
// a calendar that drops from a filled button — as Manasik's date fields, not the browser's own.
// Light or dark, Monday first, and it closes on the click like a select. Values are `yyyy-mm-dd`,
// the same as the native date input it replaces. Oneg: dates in the app's language (`lang`), and
// the words from the dictionary (`labels`: clear, today, prev, next).

import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** A local day as `yyyy-mm-dd`. */
export const toIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** `yyyy-mm-dd` as a local day; null for anything else. */
export function fromIso(value) {
  const [y, m, d] = (value ?? "").split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
}

export const firstOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);

/** Six weeks from the Monday on or before the 1st — every month fits. */
function monthGrid(month) {
  const first = firstOfMonth(month);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
}

export function DateField({ id, value, onChange, onBlur, min, max, placeholder = "Pick a date", invalid, clearable, className, lang = "en", labels = {} }) {
  const picked = fromIso(value);
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => firstOfMonth(picked ?? new Date()));
  const todayIso = toIso(new Date());
  const allowed = (iso) => (!min || iso >= min) && (!max || iso <= max);

  const choose = (iso) => {
    onChange(iso);
    setOpen(false);
    onBlur?.();
  };

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Opens on the picked day's month, or this one.
        if (next) setMonth(firstOfMonth(fromIso(value) ?? new Date()));
        else onBlur?.();
      }}
    >
      <Popover.Trigger
        render={
          <button
            id={id}
            type="button"
            aria-invalid={invalid || undefined}
            className={cn(
              "flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl bg-muted px-3.5 text-start text-[0.9375rem] text-foreground outline-none transition-colors hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/30",
              invalid && "ring-2 ring-red-500/50",
              className
            )}
          />
        }
      >
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
        <span className={cn("min-w-0 flex-1 truncate tabular-nums", !picked && "text-muted-foreground")}>
          {picked ? picked.toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" }) : placeholder}
        </span>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-[150]">
          <Popover.Popup
            // Escape closes the calendar only, not what it's in.
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.nativeEvent.stopImmediatePropagation();
                setOpen(false);
              }
            }}
            className="w-72 rounded-xl bg-popover p-3 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none dark:bg-black dark:shadow-none"
          >
            <CalendarGrid value={value ?? ""} month={month} onMonth={setMonth} onPick={choose} min={min} max={max} lang={lang} labels={labels} />

            {(clearable || allowed(todayIso)) && (
              <div className="mt-2 flex items-center justify-between">
                {clearable && value ? (
                  <button type="button" onClick={() => choose("")} className="h-8 cursor-pointer rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                    {labels.clear ?? "Clear"}
                  </button>
                ) : (
                  <span />
                )}
                {allowed(todayIso) && (
                  <button type="button" onClick={() => choose(todayIso)} className="h-8 cursor-pointer rounded-md px-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted">
                    {labels.today ?? "Today"}
                  </button>
                )}
              </div>
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/**
 * The month on its own — arrows to step it, Monday first, the picked day black/white, today
 * grey — for a calendar shown inside something else.
 */
export function CalendarGrid({ value, month, onMonth, onPick, min, max, lang = "en", labels = {} }) {
  const todayIso = toIso(new Date());
  const allowed = (iso) => (!min || iso >= min) && (!max || iso <= max);
  const step = (by) => onMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));
  // the weekdays in the app's language, Monday first (2024-01-01 was a Monday)
  const weekdays = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(lang, { weekday: "narrow" }));
  return (
    <>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label={labels.prev ?? "Previous month"} onClick={() => step(-1)} className="grid size-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <ChevronLeft className="size-4 rtl:rotate-180" />
        </button>
        <p className="text-sm font-semibold">{month.toLocaleDateString(lang, { month: "long", year: "numeric" })}</p>
        <button type="button" aria-label={labels.next ?? "Next month"} onClick={() => step(1)} className="grid size-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <ChevronRight className="size-4 rtl:rotate-180" />
        </button>
      </div>
      <div className="grid grid-cols-7">
        {weekdays.map((day, i) => (
          <span key={i} className="grid h-8 place-items-center text-xs font-medium text-muted-foreground">
            {day}
          </span>
        ))}
        {monthGrid(month).map((day) => {
          const iso = toIso(day);
          const outside = day.getMonth() !== month.getMonth();
          const selected = iso === value;
          return (
            <button
              key={iso}
              type="button"
              disabled={!allowed(iso)}
              onClick={() => onPick(iso)}
              aria-pressed={selected}
              className={cn(
                "mx-auto grid size-9 cursor-pointer place-items-center rounded-md text-sm tabular-nums transition-colors",
                "disabled:pointer-events-none disabled:opacity-30",
                selected
                  ? "bg-foreground font-semibold text-background"
                  : iso === todayIso
                    ? "bg-muted font-semibold text-foreground"
                    : outside
                      ? "text-muted-foreground/50 hover:bg-muted"
                      : "text-foreground hover:bg-muted"
              )}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>
    </>
  );
}

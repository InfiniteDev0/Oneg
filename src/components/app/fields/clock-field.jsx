"use client";

// Barista's TimeField (components/admin/TimeField.tsx), ported to JS for Oneg as ClockField (Oneg
// already has a TimeField, Milo's, in notes): a time of day, picked from three short columns —
// hour, minute, am/pm — that drop from a filled button, as the DateField beside it does, not the
// browser's own. Values are `HH:mm` in 24 hours, or '' for none. Oneg: the words from the
// dictionary (`labels`: hour, minute, ampm, clear, done, am, pm).

import { useEffect, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const pad = (n) => String(n).padStart(2, "0");

/** `HH:mm` as its parts on a 12-hour clock; null for ''. */
function parse(value) {
  const [h, m] = (value ?? "").split(":").map(Number);
  if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return null;
  return { hour: h % 12 || 12, minute: m, pm: h >= 12 };
}

const join = (hour, minute, pm) => `${pad((hour % 12) + (pm ? 12 : 0))}:${pad(minute)}`;

/** "2:30 pm". */
export function formatTime(value, labels = {}) {
  const t = parse(value);
  return t ? `${t.hour}:${pad(t.minute)} ${t.pm ? labels.pm ?? "pm" : labels.am ?? "am"}` : "";
}

export function ClockField({ value, onChange, placeholder = "Any time", disabled, className, labels = {}, "aria-label": ariaLabel }) {
  const [open, setOpen] = useState(false);
  const t = parse(value);
  // Picking one part first fills the others in: on the hour, in the morning.
  const hour = t?.hour ?? null;
  const minute = t?.minute ?? null;
  const pm = t?.pm ?? null;
  const set = (next) => {
    // Picking 12 means noon unless am/pm says otherwise.
    const nextPm = next.pm ?? (next.hour === 12 ? true : (pm ?? false));
    onChange(join(next.hour ?? hour ?? 12, next.minute ?? minute ?? 0, nextPm));
  };

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        disabled={disabled}
        render={
          <button
            type="button"
            aria-label={ariaLabel}
            className={cn(
              "flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl bg-muted px-3.5 text-start text-[0.9375rem] text-foreground outline-none transition-colors hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/30 disabled:pointer-events-none disabled:opacity-50",
              className
            )}
          />
        }
      >
        <Clock className="size-4 shrink-0 text-muted-foreground" />
        <span className={cn("min-w-0 flex-1 truncate tabular-nums", !t && "text-muted-foreground")}>{t ? formatTime(value, labels) : placeholder}</span>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-[150]">
          <Popover.Popup
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.nativeEvent.stopImmediatePropagation();
                setOpen(false);
              }
            }}
            className="w-60 rounded-xl bg-popover p-2 text-popover-foreground shadow-lg ring-1 ring-foreground/10 outline-none dark:bg-black dark:shadow-none"
          >
            <div className="grid grid-cols-3 gap-1">
              <Column label={labels.hour ?? "Hour"} items={HOURS} picked={hour} show={String} onPick={(h) => set({ hour: h })} />
              <Column label={labels.minute ?? "Minute"} items={MINUTES} picked={minute} show={pad} onPick={(m) => set({ minute: m })} />
              <Column
                label={labels.ampm ?? "Am or pm"}
                items={[0, 1]}
                picked={pm === null ? null : pm ? 1 : 0}
                show={(p) => (p ? labels.pm ?? "pm" : labels.am ?? "am")}
                onPick={(p) => set({ pm: p === 1 })}
              />
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-black/[0.07] pt-2 dark:border-white/[0.08]">
              {value ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    setOpen(false);
                  }}
                  className="h-8 cursor-pointer rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {labels.clear ?? "Clear"}
                </button>
              ) : (
                <span />
              )}
              <button type="button" onClick={() => setOpen(false)} className="h-8 cursor-pointer rounded-md px-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted">
                {labels.done ?? "Done"}
              </button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** One column of choices, scrolling on its own, the picked one filled and scrolled into view. */
function Column({ label, items, picked, show, onPick }) {
  const list = useRef(null);
  // On opening, the picked one is in view.
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "center" });
  }, []);

  return (
    <div ref={list} role="listbox" aria-label={label} className="scrollbar-none flex max-h-52 flex-col gap-0.5 overflow-y-auto">
      {items.map((n) => (
        <button
          key={n}
          type="button"
          role="option"
          aria-selected={picked === n}
          onClick={() => onPick(n)}
          className={cn("h-9 shrink-0 cursor-pointer rounded-lg text-sm font-medium tabular-nums transition-colors", picked === n ? "bg-foreground text-background" : "text-foreground hover:bg-muted")}
        >
          {show(n)}
        </button>
      ))}
    </div>
  );
}

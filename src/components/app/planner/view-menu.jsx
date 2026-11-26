"use client";

// The view menu under "Week ▾", laid out as Notion Calendar's:
//   Day 1 or D · Week 0 or W · Month M   (a tick beside the one shown)
//   Number of days ›   2 to 9 days (2 … 9), or Other… (up to 14)
//   View settings ›    Weekends (Ctrl Shift E), Week numbers, General settings (Ctrl ,)
// The side menus open beside the row, on hover or a click.

import { useState } from "react";
import { Check, ChevronDown, ChevronRight } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const ROW =
  "flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-start text-[13px] transition-colors hover:bg-foreground/[0.06] data-[open=true]:bg-foreground/[0.06]";
const KEYS = "ms-auto ps-4 text-xs font-medium text-muted-foreground";
const PANEL = "absolute start-full top-0 z-10 ms-1.5 flex w-48 flex-col gap-0.5 rounded-lg bg-popover p-1.5 text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 animate-in fade-in-0";

function Tick({ on }) {
  return <span className="grid w-4 shrink-0 place-items-center">{on && <Check className="size-3.5" />}</span>;
}

export function ViewMenu({ t, view, count, weekends, weekNumbers, onView, onWeekends, onWeekNumbers, onSettings }) {
  const v = t.views;
  const [open, setOpen] = useState(false);
  const [sub, setSub] = useState(null);
  const [other, setOther] = useState("");

  const label = view === "days" ? v.days.replace("{n}", count) : v[view];
  const pick = (next, n) => {
    onView(next, n);
    setOpen(false);
  };
  const close = (next) => {
    setOpen(next);
    if (!next) {
      setSub(null);
      setOther("");
    }
  };

  return (
    <Popover open={open} onOpenChange={close}>
      <PopoverTrigger
        render={
          <button type="button" className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-semibold transition-colors hover:bg-foreground/[0.05]">
            {label}
            <ChevronDown className="size-3.5 text-muted-foreground" />
          </button>
        }
      />
      <PopoverContent align="end" sideOffset={6} className="w-56 gap-0.5 p-1.5">
        {[
          ["day", "1 / D"],
          ["week", "0 / W"],
          ["month", "M"],
        ].map(([key, keys]) => (
          <button key={key} type="button" onMouseEnter={() => setSub(null)} onClick={() => pick(key)} className={ROW}>
            <Tick on={view === key} />
            {v[key]}
            <span className={KEYS}>{keys}</span>
          </button>
        ))}

        <div className="my-1 h-px bg-border" />

        {/* Number of days › */}
        <div className="relative" onMouseEnter={() => setSub("days")}>
          <button type="button" data-open={sub === "days"} onClick={() => setSub(sub === "days" ? null : "days")} className={ROW}>
            <Tick on={view === "days"} />
            {v.numberOfDays}
            <ChevronRight className="ms-auto size-3.5 text-muted-foreground rtl:rotate-180" />
          </button>
          {sub === "days" && (
            <div className={PANEL}>
              {[2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <button key={n} type="button" onClick={() => pick("days", n)} className={ROW}>
                  <Tick on={view === "days" && count === n} />
                  {v.days.replace("{n}", n)}
                  <span className={KEYS}>{n}</span>
                </button>
              ))}
              <div className="my-1 h-px bg-border" />
              {/* Other…: a number up to 14, then Enter */}
              <label className="flex h-8 items-center gap-2 px-2 text-[13px]">
                <Tick on={view === "days" && count > 9} />
                <input
                  value={other}
                  onChange={(e) => setOther(e.target.value.replace(/\D/g, "").slice(0, 2))}
                  onKeyDown={(e) => {
                    const n = Number(other);
                    if (e.key === "Enter" && n >= 2 && n <= 14) pick("days", n);
                  }}
                  inputMode="numeric"
                  placeholder={v.other}
                  aria-label={v.other}
                  className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-foreground"
                />
                <span className="text-xs text-muted-foreground">2–14</span>
              </label>
            </div>
          )}
        </div>

        <div className="my-1 h-px bg-border" />

        {/* View settings › */}
        <div className="relative" onMouseEnter={() => setSub("settings")}>
          <button type="button" data-open={sub === "settings"} onClick={() => setSub(sub === "settings" ? null : "settings")} className={ROW}>
            <Tick on={false} />
            {v.viewSettings}
            <ChevronRight className="ms-auto size-3.5 text-muted-foreground rtl:rotate-180" />
          </button>
          {sub === "settings" && (
            <div className={cn(PANEL, "w-60")}>
              <button type="button" role="menuitemcheckbox" aria-checked={weekends} onClick={onWeekends} className={ROW}>
                <Tick on={weekends} />
                {v.weekends}
                <span className={KEYS}>Ctrl Shift E</span>
              </button>
              <button type="button" role="menuitemcheckbox" aria-checked={weekNumbers} onClick={onWeekNumbers} className={ROW}>
                <Tick on={weekNumbers} />
                {v.weekNumbers}
              </button>
              <div className="my-1 h-px bg-border" />
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onSettings();
                }}
                className={ROW}
              >
                <Tick on={false} />
                {v.general}
                <span className={KEYS}>Ctrl ,</span>
              </button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

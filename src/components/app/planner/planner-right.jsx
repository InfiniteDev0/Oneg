"use client";

// The planner's right side, laid out as Notion Calendar's:
//   the top            Search events (it lists the plans that match), and fold the side
//   Getting started    four first steps, ticked as they're done; ✕ puts it away for good
//   Coming up          the next plans, soonest first
//   Lara               what's coming up, and health programmes near you
//   Shortcuts          the planner's keys

import { forwardRef, useState } from "react";
import { ChevronDown, CircleCheck, Circle, PanelRight, Search, X } from "lucide-react";
import { OPEN_LARA } from "@/components/lara/lara-chat";
import { createPreference } from "@/lib/preference";
import { usePref } from "@/lib/account";
import { cn } from "@/lib/utils";
import { fromDayKey, kindOf, sameDay, startOf, timeLabel, upcoming } from "@/lib/planner";
import { ICON_BUTTON } from "./planner-side";

const WELCOME = createPreference("oneg:planner-welcome", ["open", "closed"], "open");
const ask = (text) => window.dispatchEvent(new CustomEvent(OPEN_LARA, { detail: { ask: text } }));

const CARD = "flex flex-col gap-1 border-b border-border px-4 py-4";
const KEY = "grid h-5 min-w-5 place-items-center rounded border border-border bg-foreground/[0.04] px-1 text-[11px] font-medium text-muted-foreground";

// "Today 9:30", "Tomorrow 14:00", "Tue 3 Dec, 10:00"
export function whenLabel(ev, lang, t) {
  const at = startOf(ev);
  const time = timeLabel(ev.startHour, ev.startMin, lang);
  const now = new Date();
  if (sameDay(at, now)) return `${t.today} ${time}`;
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (sameDay(at, tomorrow)) return `${t.tomorrow} ${time}`;
  return `${fromDayKey(ev.date).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
}

// Lara's face: her two white eyes on the gradient chip, as on the Ask Lara pill
function LaraFace({ className }) {
  return (
    <span className={cn("oneg-lara-face shrink-0 rounded-[5px]", className)} aria-hidden="true">
      <span className="flex gap-[2px]">
        <span className="h-[5px] w-[3px] rounded-full bg-white" />
        <span className="h-[5px] w-[3px] rounded-full bg-white" />
      </span>
    </span>
  );
}

// a section that folds: its heading with a chevron at the end; open or shut is remembered.
// `folded` takes the heading's place while it's shut (Lara's: the Ask Lara pill)
function Fold({ id, title, folded, children }) {
  const key = `oneg:planner-fold-${id}`;
  const [open, setOpen] = useState(() => {
    try {
      return window.localStorage.getItem(key) !== "shut";
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOpen((v) => {
      try {
        window.localStorage.setItem(key, v ? "shut" : "open");
      } catch {
        // storage blocked: it just isn't remembered
      }
      return !v;
    });
  };
  if (!open && folded)
    return (
      <div className={cn(CARD, "flex-row items-center justify-between py-2.5")}>
        {folded}
        <button type="button" onClick={toggle} aria-expanded={false} aria-label={typeof title === "string" ? title : id} className="grid size-7 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.04] hover:text-foreground">
          <ChevronDown className="size-4 -rotate-90 rtl:rotate-90" />
        </button>
      </div>
    );
  return (
    <div className={cn(CARD, !open && "py-2.5")}>
      <button type="button" onClick={toggle} aria-expanded={open} className="-mx-2 flex cursor-pointer items-center justify-between rounded-md px-2 py-1 text-start transition-colors hover:bg-foreground/[0.04]">
        <span className="text-sm font-semibold">{title}</span>
        <ChevronDown className={cn("size-4 text-muted-foreground transition-transform duration-200", !open && "-rotate-90 rtl:rotate-90")} />
      </button>
      {open && <div className="flex flex-col gap-1 pt-1">{children}</div>}
    </div>
  );
}

function PlanRow({ ev, people, lang, t, onOpen }) {
  const who = people.find((p) => p.id === ev.who);
  return (
    <button type="button" onClick={() => onOpen(ev)} className="-mx-2 flex cursor-pointer items-start gap-2.5 rounded-md px-2 py-1.5 text-start transition-colors hover:bg-foreground/[0.04]">
      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", kindOf(ev.kind).dot)} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[13px] font-medium">{ev.title}</span>
        <span className="truncate text-[11px] text-muted-foreground">
          {whenLabel(ev, lang, t)}
          {who && ev.who !== "me" ? ` · ${who.name}` : ""}
        </span>
      </span>
    </button>
  );
}

export const PlannerRight = forwardRef(function PlannerRight({ t, lang, events, people, hidden, family, exported, query, onQuery, onOpen, onAdd, onExport, onFold }, searchRef) {
  const r = t.right;
  const welcome = usePref(WELCOME) === "open";
  const visible = events.filter((e) => !hidden.includes(e.who));
  const q = query.trim().toLowerCase();
  const found = q
    ? [...events]
        .filter((e) => [e.title, e.note, e.place].some((s) => s?.toLowerCase().includes(q)))
        .sort((a, b) => startOf(b) - startOf(a))
    : [];
  const next = upcoming(visible).slice(0, 5);

  const steps = [
    { key: "first", done: events.length > 0, run: () => onAdd() },
    { key: "family", done: family.length > 0, run: () => document.querySelector("[data-add-member]")?.click() },
    { key: "meeting", done: events.some((e) => e.kind === "meeting"), run: () => onAdd({ kind: "meeting" }) },
    { key: "export", done: exported, run: onExport },
  ];

  return (
    <aside className="flex w-80 shrink-0 flex-col border-s border-border bg-foreground/[0.015]">
      <div className="flex h-12 shrink-0 items-center gap-1 px-2">
        <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-muted-foreground focus-within:bg-foreground/[0.05]">
          <Search className="size-4 shrink-0" />
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onQuery("")}
            placeholder={r.search}
            aria-label={r.search}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button type="button" onClick={() => onQuery("")} aria-label={r.clear} className="grid size-5 cursor-pointer place-items-center rounded hover:text-foreground">
              <X className="size-3.5" />
            </button>
          )}
        </label>
        <button type="button" onClick={onFold} aria-label={r.fold} title={r.fold} className={ICON_BUTTON}>
          <PanelRight className="size-4.5 rtl:-scale-x-100" />
        </button>
      </div>

      <div className="scrollbar-pill min-h-0 flex-1 overflow-y-auto border-t border-border">
        {q ? (
          <div className={CARD}>
            <span className="pb-1 text-xs text-muted-foreground">{found.length ? r.found.replace("{n}", found.length) : r.foundNone}</span>
            {found.map((ev) => (
              <PlanRow key={ev.id} ev={ev} people={people} lang={lang} t={t} onOpen={onOpen} />
            ))}
          </div>
        ) : (
          <>
            {welcome && (
              <div className={CARD}>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{r.welcome}</span>
                  <button type="button" onClick={() => WELCOME.set("closed")} aria-label={r.close} className="grid size-6 cursor-pointer place-items-center rounded text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground">
                    <X className="size-4" />
                  </button>
                </div>
                {steps.map((step) => (
                  <button key={step.key} type="button" onClick={step.run} className="-mx-2 flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-start text-[13px] transition-colors hover:bg-foreground/[0.04]">
                    {step.done ? <CircleCheck className="size-4.5 shrink-0 text-emerald-500" /> : <Circle className="size-4.5 shrink-0 text-muted-foreground/60" />}
                    <span className={cn(step.done && "text-muted-foreground line-through decoration-muted-foreground/50")}>{r.steps[step.key]}</span>
                  </button>
                ))}
              </div>
            )}

            <Fold id="upcoming" title={r.upcoming}>
              {next.length === 0 ? (
                <p className="text-xs leading-relaxed text-muted-foreground">{r.upcomingEmpty}</p>
              ) : (
                next.map((ev) => <PlanRow key={ev.id} ev={ev} people={people} lang={lang} t={t} onOpen={onOpen} />)
              )}
            </Fold>

            <Fold
              id="lara"
              title={
                <span className="flex items-center gap-2">
                  <LaraFace className="size-5" />
                  {r.lara}
                </span>
              }
              folded={
                // folded, the top bar's Ask Lara pill: it opens her
                <button
                  type="button"
                  onClick={() => window.dispatchEvent(new CustomEvent(OPEN_LARA))}
                  className="oneg-lara-pill h-7 shrink-0 cursor-pointer"
                >
                  <span className="flex h-full items-center gap-1.5 ps-3 pe-2 text-[0.8125rem] font-medium text-muted-foreground">
                    {r.askLara}
                    <LaraFace className="size-[1.05rem]" />
                  </span>
                </button>
              }
            >
              <p className="pb-2 text-xs leading-relaxed text-muted-foreground">{r.laraBody}</p>
              <div className="flex flex-col gap-2">
                <button type="button" onClick={() => ask(t.laraPrompt)} className="oneg-lara-card flex cursor-pointer items-center gap-3 p-3 text-start outline-none">
                  <span className="min-w-0 flex-1 text-[13px] font-semibold">{r.laraWeek}</span>
                  <LaraFace className="size-[1.1rem]" />
                </button>
                <button type="button" onClick={() => ask(t.programmesPrompt)} className="oneg-lara-card flex cursor-pointer items-center gap-3 p-3 text-start outline-none">
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-[13px] font-semibold">{r.programmes}</span>
                    <span className="text-xs text-muted-foreground">{r.programmesBody}</span>
                  </span>
                  <LaraFace className="size-[1.1rem]" />
                </button>
              </div>
            </Fold>

            <Fold id="shortcuts" title={r.shortcuts}>
              {[
                [r.keys.add, ["C"]],
                [r.keys.today, ["T"]],
                [r.keys.move, ["←", "→"]],
                [r.keys.views, ["D", "W", "M"]],
                [r.keys.find, ["/"]],
              ].map(([label, keys]) => (
                <div key={label} className="flex items-center justify-between py-1 text-[13px] text-muted-foreground">
                  {label}
                  <span className="flex gap-1">
                    {keys.map((k) => (
                      <kbd key={k} className={KEY}>
                        {k}
                      </kbd>
                    ))}
                  </span>
                </div>
              ))}
            </Fold>
          </>
        )}
      </div>
    </aside>
  );
});

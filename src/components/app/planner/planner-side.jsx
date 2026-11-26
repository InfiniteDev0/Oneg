"use client";

// The planner's left side, laid out as Notion Calendar's:
//   the top        fold the side, find a plan, add a plan
//   the month      MonthPicker: the week being looked at shaded, today in red
//   Meet with…     type a name: you, your family (and your doctors, once saved) to plan with
//   the calendars  yours (Default) and each family member's, ticked to show; add someone
//   Export         your plans as a calendar file for Google, Apple or Outlook

import { useState } from "react";
import { CalendarArrowUp, PanelLeft, PenSquare, Plus, Search, UserRound, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { DEMO_ACCOUNT } from "@/lib/demo-account";
import { addMember, removeMember, toggleHidden } from "@/lib/planner";
import { MonthPicker } from "./month-picker";

export const ICON_BUTTON =
  "grid size-8 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground";
const ROW = "flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] transition-colors hover:bg-foreground/[0.04]";

export function PlannerSide({ t, lang, anchor, events, people, hidden, onPick, onAdd, onFind, onFold, onExport }) {
  const s = t.side;
  const [naming, setNaming] = useState(null);
  const [meet, setMeet] = useState("");
  const busy = new Set(events.filter((e) => !hidden.includes(e.who)).map((e) => e.date));
  const matches = meet.trim() ? people.filter((p) => p.name.toLowerCase().includes(meet.trim().toLowerCase())) : [];

  const add = () => {
    if (naming?.trim()) addMember(naming);
    setNaming(null);
  };

  return (
    <aside className="flex w-72 shrink-0 flex-col border-e border-border bg-foreground/[0.015]">
      <div className="flex h-12 shrink-0 items-center justify-between px-2">
        <button type="button" onClick={onFold} aria-label={s.fold} title={s.fold} className={ICON_BUTTON}>
          <PanelLeft className="size-4.5 rtl:-scale-x-100" />
        </button>
        <span className="flex">
          <button type="button" onClick={onFind} aria-label={t.right.search} title={t.right.search} className={ICON_BUTTON}>
            <Search className="size-4.5" />
          </button>
          <button type="button" onClick={onAdd} aria-label={t.add} title={`${t.add} (C)`} className={ICON_BUTTON}>
            <PenSquare className="size-4.5" />
          </button>
        </span>
      </div>

      <div className="scrollbar-pill flex min-h-0 flex-1 flex-col overflow-y-auto pb-4">
        <MonthPicker value={anchor} lang={lang} busy={busy} labels={s} onPick={onPick} />

        {/* Meet with…: someone to plan something with */}
        <div className="mt-5 flex flex-col gap-1.5 border-t border-border px-2 pt-4">
          <span className="px-2 text-[13px] font-semibold">{s.meetTitle}</span>
          <label className="flex h-9 items-center gap-2 rounded-lg bg-foreground/[0.05] px-2.5">
            <UserRound className="size-4 shrink-0 text-muted-foreground" />
            <input
              value={meet}
              onChange={(e) => setMeet(e.target.value)}
              placeholder={s.meet}
              aria-label={s.meet}
              className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
            />
          </label>
          {meet.trim() && (
            <div className="flex flex-col">
              {matches.length === 0 ? (
                <p className="px-2 py-1.5 text-xs text-muted-foreground">{s.meetNone}</p>
              ) : (
                matches.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onAdd({ who: p.id });
                      setMeet("");
                    }}
                    className={cn(ROW, "cursor-pointer text-start")}
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.colour }} />
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="text-[11px] text-muted-foreground">{s.planWith}</span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* the calendars: yours and your family's */}
        <div className="mt-5 flex flex-col gap-0.5 border-t border-border px-2 pt-4">
          <span className="truncate px-2 pb-1 text-xs font-medium text-muted-foreground">{DEMO_ACCOUNT.email}</span>
          {people.map((p) => {
            const shown = !hidden.includes(p.id);
            return (
              <div key={p.id} className={cn(ROW, "group")}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={shown}
                  onClick={() => toggleHidden(p.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-start"
                >
                  <span
                    className="grid size-4 shrink-0 place-items-center rounded-[5px] border-2 transition-colors"
                    style={{ borderColor: p.colour, backgroundColor: shown ? p.colour : "transparent" }}
                  />
                  <span className="truncate font-medium">{p.name}</span>
                  {p.id === "me" && <span className="shrink-0 text-xs text-muted-foreground">{s.default}</span>}
                </button>
                {p.id !== "me" && (
                  <button
                    type="button"
                    onClick={() => removeMember(p.id)}
                    aria-label={s.removeMember.replace("{name}", p.name)}
                    className="grid size-6 cursor-pointer place-items-center rounded text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            );
          })}
          {/* Kenya's public holidays, as a calendar of their own */}
          <button
            type="button"
            role="checkbox"
            aria-checked={!hidden.includes("holidays")}
            onClick={() => toggleHidden("holidays")}
            className={cn(ROW, "cursor-pointer text-start")}
          >
            <span
              className="grid size-4 shrink-0 place-items-center rounded-[5px] border-2 border-emerald-500 transition-colors"
              style={{ backgroundColor: hidden.includes("holidays") ? "transparent" : "#10b981" }}
            />
            <span className="truncate font-medium">{s.holidays}</span>
          </button>
          {naming == null ? (
            <button type="button" data-add-member onClick={() => setNaming("")} className={cn(ROW, "cursor-pointer text-muted-foreground hover:text-foreground")}>
              <Plus className="size-4" />
              {s.addMember}
            </button>
          ) : (
            <input
              autoFocus
              value={naming}
              onChange={(e) => setNaming(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") add();
                if (e.key === "Escape") setNaming(null);
              }}
              onBlur={add}
              placeholder={s.memberName}
              aria-label={s.addMember}
              className="mx-1 h-8 rounded-md bg-foreground/[0.05] px-2.5 text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          )}
        </div>

        {/* your plans, for another calendar app */}
        <div className="mt-5 border-t border-border px-2 pt-4">
          <button
            type="button"
            onClick={onExport}
            disabled={events.length === 0}
            className={cn(ROW, "w-full cursor-pointer text-muted-foreground hover:text-foreground disabled:cursor-default disabled:opacity-50")}
          >
            <CalendarArrowUp className="size-4" />
            {s.export}
          </button>
          <p className="px-2 pt-1 text-[11px] leading-relaxed text-muted-foreground">{s.exportBody}</p>
        </div>
      </div>
    </aside>
  );
}
